# ADR-MAP-13：配置定义、规则与配置实例（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 契约状态：**Draft**；验收状态：**not-run**。
> 日期：2026-12-05
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1，MAP-D10、
> MAP-I6/I14、WP-19/WP-12B、AT-09/16/25）、ADR-MAP-03（RefScope/精确引用）、
> ADR-MAP-04（ParamValue/表达式/变量 history 行）、ADR-G2-05（单树 + overlay）、
> ADR-MAP-14（PartProperties，后续契约）、`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md`
> §3.13 的 Configurations/Configured Properties/Managing Configurations/
> Part Studio/Assembly Configurations/Visibility Conditions/Input Propagation。
> 影响面：shared 配置 DTO、Part Studio definition plane、FeatureOp/变量/引用、
> eval/cache/tree/BOM、Assembly 输入传播、MCP、迁移/dual-read。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥、native 构建证据或客户数据。

---

## 1. 背景与问题

1. 现有后端存在 config overlay 与 config-scoped cache 切片，但公开契约缺少完整
   configuration set、定义、规则与精确配置实例；不能把该切片写成配置能力已完成。
2. **MAP-D10 不得把 config 简化成一个上下文对象。** `ConfigContext` 只表示一次
   求值所选的值；属性定义、feature/变量配置规则、Part 属性规则、可见性条件与
   输入传播都是 Part Studio 的持久设计事实，属于 definition plane。
3. Onshape 类别语义包括：文档定义 list/range/checkbox 配置属性；feature 可被
   suppress、参数可设为配置值/表达式或从配置列表选择；变量可覆盖；part number、
   description、material、自定义属性可配置；visibility conditions 控制特征/界面
   可见性；input propagation 将所选配置值传给装配。
4. 规格 §3.13 当前对上述六项只列概念行，未给逐字段目标 DTO。本 ADR 决定架构
   边界与可执行不变量，不宣称已经复原 Onshape 的配置表格、默认值或全部 UI 细节。
5. ADR-G2-05 已选择**单棵历史树 + config overlay**，并指出 overlay target 不受
   feature ownership 级联保护。若采用 per-config 树，会复制 Feature/Output/Part
   身份，并造成引用、迁移、缓存与 undo 爆炸；若删除 feature 不清理规则，则会留下
   orphan config value。

## 2. 决策

### 2.1 两类事实必须分开

- **定义事实**：`ConfigDefinition`、配置属性 schema、`ConfigRule`、configured
  PartProperties、visibility conditions、input propagation；随文档版本化，经标准
  FeatureOp/command journal 修改、审计与 undo。
- **选择事实**：`ConfigurationInstance = {configDefinitionVersion, selectedValues}`，
  由精确 `VersionRef` 定位其定义所在文档快照；`ConfigContext` 是它在一次
  preview/commit/eval/resolve/read 中的显式载体。
- 切换选择不是改写 feature base params，也不隐式修改定义。需要共享、发布或绑定到
  assembly occurrence 的选择必须成为显式类型化记录/命令；禁止依赖进程级“当前配置”。
- **`unconfigured` 与 `configured` 必须分开**（不是 `kind:"default"` 一概跳过规则）：
  - `unconfigured`：该工作区**根本没有配置定义/规则**，只求值单树 base params、
    base variables、base PartProperties；
  - `configured`：该工作区**有配置定义/规则**。只要规则存在，**默认配置也必须
    按规则求值**——用经校验的默认选择（default options/ranges/checkbox）构造一个
    `ConfigContext`，即使没有任何显式选择；**不得**因为“没有显式选择”就绕过
    overlay 规则退回 base params。否则“配置了默认值的特征”和“未配置的 legacy
    几何”会产生不同语义。
  - 缺失、未知、无法解析的配置**不得**降级成 `unconfigured`；必须 fail-closed。

### 2.2 版本化 ConfigDefinition

以下是契约草案，不是已冻结的 shared TypeScript ABI：

```ts
interface ConfigDefinition {
  workspaceRef: WorkspaceRef;       // 所属 Part Studio typed tab
  configSchemaVersion: string;      // DTO/序列化契约版本
  configDefinitionVersion: string;  // 本工作区定义与规则的不可变修订
  properties: ConfigPropertyDef[];
  rules: ConfigRule[];
  visibilityConditions: VisibilityCondition[];
  inputPropagations: ConfigInputPropagation[];
}

type ConfigPropertyDef =
  | { propertyId: string; name: string; kind: "list";
      options: Array<{ optionId: string; value: ParamValue }>;
      defaultOptionId: string }
  | { propertyId: string; name: string; kind: "range";
      valueType: "number" | "length" | "angle";
      minimum: ParamValue; maximum: ParamValue; step?: ParamValue;
      defaultValue: ParamValue }
  | { propertyId: string; name: string; kind: "checkbox";
      defaultValue: boolean };

type ConfigValueSource =
  | { kind: "constant"; value: ParamValue }
  | { kind: "property"; propertyId: string }
  | { kind: "expression"; expression: ExprWithUnits }
  | { kind: "listChoice"; propertyId: string;
      choices: Array<{ optionId: string; value: ParamValue }> };

type ConfigRule =
  | { ruleId: string; kind: "feature.suppression";
      target: { featureId: string }; suppressed: ConfigPredicate }
  | { ruleId: string; kind: "feature.parameter";
      target: { featureId: string; fieldKey: string };
      value: ConfigValueSource }
  | { ruleId: string; kind: "variable.override";
      target: { variableId: string }; value: ConfigValueSource }
  | { ruleId: string; kind: "part.property";
      target: { partId: string; propertyId: string };
      value: PartPropertyValueSource };
```

- `propertyId/optionId/ruleId` 是命名服务分配的不透明稳定 ID；name 只是显示名，
  不得作为引用。复制/fork/import 显式 remap，undo 恢复原 ID。
- list option 的值必须同型且 optionId 唯一；range 只接受有限、同量纲数值，并按
  min/max/step 校验；checkbox 只接受 boolean。default 必须在创建选择时通过同一
  validator，非法定义 fail-closed。
- `fieldKey` 来自版本化 FeatureDefinition/manifest 的稳定字段键，不是显示标签、
  数组下标或 JSON 猜测路径；`variableId` 指向 ADR-MAP-04 的变量 history 行。
- 参数 overlay 只改变 active config 的有效 `ParamValue`，base params 保留。无规则时
  使用 base 值；有 suppression 规则时其布尔结果决定有效 suppression，否则使用 base
  suppression。suppression 不是删除，级联语义仍归 ordered-history evaluator。
- `listChoice` 显式表达“从配置列表选择”，每个 option 到目标 enum/quantity/boolean
  的映射必须完整且类型匹配；不得按 option 名称或位置猜测。
- 表达式复用 ADR-MAP-04 的纯函数、单位/量纲、依赖与错误契约；配置属性使用独立
  namespace。未知引用、循环、重复目标、非有限值、量纲错误全部 fail-closed，不回退
  0、base value 或另一配置的结果。
- 同一 target 的多个重叠规则必须有确定性的单赢家定义；本草案选择**拒绝重叠**，
  不用数组顺序或隐式优先级消解。dirty closure 同时包含配置依赖与 historyPosition。

### 2.3 配置选择、解析与身份

```ts
type SelectedConfigValue =
  | { propertyId: string; kind: "list"; optionId: string }
  | { propertyId: string; kind: "range"; value: Quantity }
  | { propertyId: string; kind: "checkbox"; value: boolean };

interface ConfigurationInstance {
  configDefinitionVersion: string;
  selectedValues: SelectedConfigValue[]; // 规范化后完整、每属性恰好一项
}

type ConfigContext =
  | { kind: "unconfigured"; versionRef: VersionRef }
  | { kind: "configured"; versionRef: VersionRef;
      instance: ConfigurationInstance };  // 无显式选择时用经校验的默认选择构造 instance（见 §2.1）
```

- `VersionRef` pin 精确 changeset/version，且其中的定义修订必须等于
  `configDefinitionVersion`；不匹配为 stale。**禁止 head fallback**，也禁止把旧选择
  静默套到最新 definition。default 变更后的新实例须显式重新选择/迁移，旧实例不变。
- 缺属性、未知 propertyId/optionId、重复值、越界、类型/量纲不符均为结构化错误；
  UI 可提交局部选择用于补全，但进入 eval/ref/cache 的 instance 必须已规范化完整。
- `resolvedConfigDigest` 由带版本的 canonicalization 计算，输入至少含 `VersionRef`、
  定义内容 digest、规范化 selectedValues 与已验证的外部传播输入；算法/canonicalization
  版本必须可追踪。digest 是缓存/完整性键，不替代 ConfigDefinition、OutputRef 或 PartId。
- Feature/Output/Part 保持单套逻辑身份；不同配置产生不同求值结果、output revision
  或 artifact，**不克隆 per-config 特征树**。
- 引用在 ADR-MAP-03 的 `RefScope{documentRef,workspaceRef,versionRef,configContext}`
  上解析。configured reference 可在不同配置解析到不同目标；编译后的
  `PersistentRef[]`/resolution entry 是 per-config 派生物，禁止跨配置直接复用。
- 每个配置独立 re-resolve；只有目标身份、revision、validity 与 digest 均匹配时才可
  复用不可变 artifact。0/1/>1、stale/ambiguous/unsupported 全部沿用 fail-closed，
  不得通过删除 config scope 来“修复”解析。

### 2.4 Configured PartProperties 与 visibility

- **`VisibilityCondition` 只针对配置输入/选项**（Onshape 语义）：它控制某个
  **配置输入（property/option）在配置界面中是否可见**，**不是** feature 抑制、
  也不是隐藏 feature-tree 行或普通对话框字段。
  - `VisibilityCondition {conditionId, targetPropertyId, visible: ConfigPredicate}`：
    predicate 由配置值比较 + and/or/not 组成，必须确定性、无副作用、可序列化；
    `targetPropertyId` 必须指向一个 ConfigPropertyDef。
  - **顺序与默认值规则**：条件按声明顺序求值，首个为真的分支决定可见性；被隐藏的
    配置输入仍保留其**默认值**（隐藏≠清空），默认值仍参与求值；可见性只影响配置
    界面的呈现与可选输入集合，不改变该输入的默认/当前值。
  - **feature 字段的条件显示另属 `FieldMetadata.conditional`**（ADR-MAP-04/07 的
    字段级条件必填/可见），不得用 VisibilityCondition 代替；feature suppression
    是独立 `ConfigRule`，不得由 VisibilityCondition 隐式承担。
- configured properties 覆盖 part number、description、material 与 custom properties；
  规则绑定 `PartId + propertyId`，其 schema/version、material 版本化库引用、pattern
  instance path 继承均服从 ADR-MAP-14，禁止把 material 存成自由字符串。
- 解析后的属性是 PartProperties 投影，不回写 base 属性。PartProperties/BOM 只消费
  **valid** output/property revision；stale/faulted/ambiguous 必须阻断 BOM、导出、
  装配与 AI，不得使用 last-healthy 属性冒充当前配置。
- visibility **不等于 suppression**：隐藏配置输入不删除历史、不改变 base params、
  不自动停止求值，也不是 ACL。可见性条件本身是定义事实，其编辑仍走标准命令/undo；
  配置界面投影键必须含 resolvedConfigDigest 与 projection schema version。

### 2.5 单树 overlay 的删除清理

- overlay/rule/visibility 是独立持久记录，target 不由 feature 独占拥有；不能依赖
  BIS `ElementOwnsChildElements` 自动级联，也不能假定 EDE 会执行配置语义。
- 删除 feature、变量行、Part、配置属性或 list option 前，必须 preflight 反向引用，
  返回受影响 rule/condition/propagation/selection 的完整清单。
- 默认策略为 **reject-if-referenced**。Owner/用户可选择显式 `cascade-cleanup`，但
  preview 必须列出将删除或重映射的精确 rule IDs；重映射必须唯一，否则拒绝。
- 删除与 cleanup 属于同一逻辑 operation group 和原子设计写边界；失败零部分修改，
  undo/redo 同时恢复 target 与规则。禁止 `keep-orphan`、静默忽略失效规则或仅在前端
  隐藏。旧库已有 orphan 只能标 `legacy-unresolved` 并阻断受影响配置求值。
- Where Used/delete protection 复用同一引用索引；Assembly 侧实现归 WP-12B/AG6，
  但契约负例不得推迟到 UI 完成后才定义。

### 2.6 Input propagation 契约（AG6）

- 传播记录包含稳定 `propagationId/sourcePropertyId`、源 `DocumentRef/WorkspaceRef/
  VersionRef/configDefinitionVersion`、目标 Assembly typed input ID、值类型/量纲与
  required 策略；source 与 target 均精确 pin，禁止 name matching 和 head fallback。
- 所选值随 occurrence/eval request 传播，**不回写源 Part Studio**，不形成全局广播。
  接收方按声明 input 校验；缺失、多源冲突、类型不符、版本漂移、传播循环均 fail-closed。
- 传播只允许显式声明的白名单输入，继承同一 actor/ACL/lease/audit/HITL 边界；不得
  借配置求值写另一文档。完整 Assembly UI/occurrence 实现后置 WP-12B，不在此宣称。

### 2.7 command/eval/cache/tree/BOM/MCP 集成

- **Command**：FeatureOp envelope 带 opId/baseRevision/actor/groupId 与完整
  ConfigContext；preview/commit 使用同一定义、选择与 validate→plan，preview 零写。
- **Eval/receipt**：请求、结果与写回回显 VersionRef、configDefinitionVersion、
  selectedValues digest、resolvedConfigDigest；MS 写回前重查，不一致零写入。
- **Cache**：键至少含 document/workspace/version、feature/port、paramsVersion/
  definitionVersion、**resolvedConfigDigest**、queryResolutionDigest、revision、
  kernel/solver id/version、tolerances 与 seed；不同配置不得只靠 eviction 隔离。
- **Tree/BOM**：树投影键含配置与 visibility schema；BOM 键含 PartId、精确版本、
  resolvedConfigDigest、有效 property/output revision。数量仍来自 occurrence count，
  不得从配置组合数推断。
- **MCP/Agent**：definition 与 selection 是不同 schema/工具参数；读取必须显式携带
  ConfigContext，写定义/规则与 cascade-cleanup 走同一权限、审计和 HITL。批量结果
  逐项回显配置与错误，禁止跨配置复用 receipt 或整批假成功。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 仅 ConfigContext，不持久化定义/规则 | 拒绝 | 配置来源不可重建，版本、undo、引用与 BOM 无法审计 |
| 每个配置一棵 feature/part 树 | 拒绝 | 身份、跨配置引用、迁移、undo 与存储组合爆炸 |
| 单树 + 无版本全局 overlay | 拒绝 | head 漂移、旧版本不可复现、cache/reference 串配置 |
| **单树 + 版本化定义/规则 overlay + 精确配置实例** | **采用** | base 设计唯一，配置可复现；身份稳定且能隔离求值与投影 |
| 隐藏即 suppress，或由 UI 猜传播 | 拒绝 | 投影污染设计记录；装配求值不确定且可能越权写入 |

## 4. 后果

### 正面

- 配置定义、选择与派生结果分层，旧版本可精确重放，MAP-D10 不再退化为 context DTO。
- 单树避免身份爆炸；config-aware eval/cache/ref/tree/BOM 消除跨配置污染。
- configured properties、visibility、propagation 有明确归属，Part/Assembly 不需二次迁移。
- 删除清理与 undo 成为同一命令语义，orphan 不再依赖所有权级联的偶然行为。

### 负面/风险

- canonicalization、定义迁移、配置依赖图与 per-config 失效是新的核心复杂度。
- 配置组合会放大求值/缓存/测试规模；必须设 per-key eviction、budget 与代表组合矩阵，
  不得以“默认配置正确”推断全部组合正确。
- 旧 overlay 缺稳定 target/版本时只能唯一映射或 fail-closed，存在人工修复成本。
- visibility 与 suppression 分离会增加 UI 解释成本，必须提供明确状态与诊断。

## 5. 迁移与回滚

1. 现有 backend config overlay 进入 legacy dual-read；新写只使用版本化定义、稳定
   property/rule/target IDs 与完整 ConfigContext，不再新增 head-only/configless 引用。
2. 旧 overlay 仅在 feature/variable/Part/field 映射唯一时迁移；否则保留原记录并标
   `legacy-unresolved`，阻断受影响配置，不按名称、数组位置或当前几何猜测。
3. 历史快照不得补写一个“看起来合理”的 VersionRef；只能在实际打开/迁移的精确
   revision 建立新实例。旧版本继续 pin 原定义，定义变更产生新 configDefinitionVersion。
4. 未知高版本 fail-closed；迁移需旧 fixture、dry-run/verify、备份与回滚。restore/copy/
   fork 按 ADR-MAP-03 保留或显式 remap ID，禁止产生 per-config 树作为迁移捷径。
5. 功能 flag 默认关闭配置求值新路径；**显式 default/no active config** 保持旧单树行为。
   但“不认识新配置格式”不等于 default，旧 reader 不得忽略 overlay 后输出 base 几何。
6. 回滚优先停止新配置写、保留新数据只读并维持双读；需要旧二进制写回时必须做经测试
   的 down-migration/remap。禁止静默丢弃定义/规则，禁止以重建空文档冒充回滚。

## 6. 验收与映射（全部 not-run）

### AT-09 Data / MAP-I6、MAP-I14

- list/range/checkbox 定义、非法 default、完整选择与 schema/version 往返；同一 VersionRef
  下两种配置产生不同 suppression/param/list/variable 结果，无 active config 保持单树。
- version+config 精确 pin；定义升级、旧选择、缺失/未知值均无 head fallback。
- 同一 configured reference 在配置 A/B 分别解析到不同目标；跨配置 resolution/cache
  负例必须失败，digest 不同不得命中同一可变 entry，歧义/失效全部 fail-closed。
- 删除 feature/变量/属性执行 reject 或显式 cascade preview；失败零写、undo 完整恢复、
  无 orphan；copy/fork/restore remap 与 Where Used/delete-protection 负例通过。
- 树/BOM/MCP key 与 receipt 含精确配置；input propagation 的版本漂移、循环、多源冲突、
  类型错误均失败，且源文档零写（Assembly 执行项归 AG6）。

### AT-16 Parameter/UI

- configured ParamValue 的单位、量纲、表达式与 listChoice 类型校验；表达式失败不回退
  0/base；变量覆盖遵守 historyPosition、依赖图与 dirty closure。
- 定义编辑、规则编辑与删除清理均一次用户动作一个 undo group；preview/commit 同 plan。
- visibility 只改变树/对话框投影，不改变设计记录或有效 suppression；隐藏不等于无权。

### AT-25 Part metadata / BOM

- part number/description/material/custom properties 按 PartId 与配置正确解析；material
  始终为版本化库引用，split/pattern/config 下属性不串，实例覆盖按 instance path。
- BOM 只读 valid property/output revision；stale/faulted/ambiguous 配置属性必须阻断，
  不消费 last-healthy，不把配置组合数当数量。

验收产物应进入 `scripts/map-harness/corpus/config`；从 not-run 变为可执行后仍需独立
复核，不能以 jsdom-only、纯 UI 截图或后端 overlay 单元测试宣称端到端完成。

## 7. 不宣称

- 不宣称配置定义、配置 UI、Assembly 传播、BOM 服务或 MCP 工具已经实现；不宣称
  Onshape 配置全量 parity、任意组合规模达标或 stale-cache 已清零。
- 不宣称本草案冻结 shared ABI、BIS schema、feature manifest 或 ports；实现仍需 AIRR、
  接口冻结、真实栈测试与规定评审。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、Stage 1 未启动，也不构成发布授权。
- 不改变既有许可边界；不宣称 owner-acting ARB 是独立 ARB/Legal 意见。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（契约草案；验收 not-run）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（本 ADR 不变更既有许可边界） |
