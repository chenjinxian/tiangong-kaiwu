# AIRR-2026-12-06 — Typed Workspace / Selection Runtime（首个受控切片）

> **状态：Owner approved 2026-12-06 for the controlled sandbox slice（D-A..D-J）；
> implementation authorized for this slice only。仍不是 ADR、不是 Gate 证据、
> 不是 Phase B 开工门、不是发布结论。本文签署时点 ADR-MAP-15 与四份 AG1 AIRR
> 仍未批准；它们已于 2026-12-06 由 Owner 另行批准（OD-01..OD-05，见
> `AG1-OWNER-DECISION-PACKET-2026-12-06.md`）；本 AIRR 的批准状态与 D-I
> Pending 状态不变。**
> 日期：2026-12-06
> Owner：chenjinxian；评审：ARB（owner-acting，非独立意见）
> 关联 Issue/需求：T1-AG（typed workspace/selection runtime 首个受控切片）；承接
> `ADR-G2-03`（Proposed）、`TYPED-WORKSPACE-AND-SELECTION-CONTRACT-2026-12-06`
> （Proposed）、`ADR-MAP-03/06/07/09`、`VERTICAL-SLICE-1-CONTRACT-2026-12-06`、
> `AG1-PHASE-B-STATUS-2026-12-06`、`SHARED-RUNTIME-BOUNDARY-2026-12-06`。
> 预计影响仓：`luban-cad/apps/web`、`luban-cad/packages/viewer`（仅边界/测试）、
> `luban-cad/packages/shared`（本切片不新增导出）；私有 MS/HUB/native 只作为契约
> 消费方，不在本 AIRR 实现。
> 是否需要 ADR：**本切片不需要新 ADR**；它只消费已存在或已提出的契约，不新增
> RPC/schema/渲染管线/求解器接口/native 接口/外部依赖。若实施中需要新增 RPC、
> BIS/schema、`documentToken` 发放面或 shared 运行时类型，必须停下另立 ADR。
> **本文件只使用公开/脱敏事实；不含私有路径、私有源码、密钥或 native 构建证据。**
> **设计时点：本文所有实现/测试/性能均为 `not-run` 的设计目标。**
> **2026-12-06 INT 补充：首个受控沙箱切片已在工作树实现（`workspace-runtime`），
> 定向 unit/jsdom 实测 10 files / 62 tests PASS；全量 web 195 files / 3087 tests
> PASS，typecheck/build/lint PASS；INT 时点 E-01..E-07 真栈 e2e 为 `not-run`。
> N9C（同日）已在隔离栈按 on/off/invalid 三模式运行最终版 spec，结果见 §14.5；
> 其中 E-01/E-02/E-03/E-05 PASS、E-04/E-06/E-07 PARTIAL（不存在“全过”结论）。
> **2026-12-07 DOCS-CLEAN3：shared 依赖基线已到 47 test files/1620 tests、
> modeling 34 files/1236 tests、freeze 33 modules `35b19c43…`（manifest
> `24875080…`）；本 AIRR 的 43/1363 为切片时点，DOCS-FINAL 的 46/1578、
> FIX3 的 46/1574 亦为历史。** 该补充不是 Gate/Phase B/发布证据；
> Owner 批准不等于实现完成、不改变 Gate、不构成发布。现行 Gate 不变：
> G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release。**

---

## 0. 摘要、边界与请求决策

**一句话：把 typed workspace/selection 契约以“惰性运行时 + 开关”的方式接入公开
前端边界，首个可判定切片只做两件事——(a) 在受控沙箱路由中注册一个 gated
Assembly tab（无 BriefcaseConnection、无写、无命令派发）；(b) 用 fixture
document/workspace 证明 per-session store 与 `SelectionDomain` 的隔离和失败关闭；
Part Studio 的路由、store、选择、undo、对话框、视口全部不改，直到独立开关点亮。**

本 AIRR 是“运行时骨架”的前置评审，不是 Assembly/Drawing 功能立项，也不是
`listTabs`/`documentToken` 的服务端实现。当前公开仓事实：

- `workspace.ts`（T1-Y，T1-AB 硬化到 `map-typed-workspace-selection/2`）已有
  `DocumentLocator`/`DocumentRef`/`TypedWorkspaceRef`/`WorkspaceRoute`/`LubanTab`/
  `TabDirectory`/`WorkspaceModule` descriptor/`SelectionRef`/`SelectionDomain`/
  legacy `CanvasSelection` 只读适配等纯契约与校验；**没有 session host、viewport、
  store、RPC、BIS 持久化或产品接线**。
- web 的路由仍使用本地 `WorkspaceRef{iTwinId,iModelId,modelId?}`；页签仍来自
  `listPartStudios`/`PartStudioInfo`；选择权威仍是模块级 `usePartStudioStore`
  的 `canvas.selection`；`connection.selectionSet` 只经 `selection-authority.ts`
  单向投影；`modeling-selection-adapter` 有测试但未接生产；没有 `listTabs`、
  `documentToken`、`CommandRegistry`、iTwin appui `Workbench`/Frontstage 壳。
- `D-09 A`（Owner 2026-12-06 已批准）把产品边界定为**单写者 Part Studio + 基本
  装配**；本切片不实现完整 Assembly/Drawing，不承诺 Onshape 全量。
- `D-06 A`（Owner 2026-12-06 已批准）要求 `shared` 只承载契约；本 AIRR 的运行时
  全部放在 `apps/web`/`packages/viewer` 边界，不把状态协调器写回 `shared`。
- **旧前提修正（2026-12-06 INT）**：设计时点“shared 无代码改动”指本切片不新增
  shared 导出。集成工作树中 shared modeling 已按 AG1 契约扩展到 31 modules /
  1018 tests（shared 全量 43 files / 1363 tests；freeze `sha256:5d96a8ce…`），
  这些属于 AG1 契约工作、不是本 AIRR 新增的 shared 导出；本切片仍遵守 D-C
  “不新增 shared 导出”。

**Owner 决策（详见 §11；Owner 2026-12-06 已按下表推荐全部批准 D-A..D-J）：**
D-A 批准本 AIRR 的首切片范围（惰性运行时 + fixture gated tab，Part Studio 零行为
变化）；D-B 批准四个开关的默认值与命名；D-C 确认本切片不新增 shared 导出；D-D
确认 gated Assembly stub 仅测试/沙箱可见还是允许产品可见；D-E 确认
`DocumentSessionHost` 的所有者与 key；D-F 确认 `PartStudioInfo.id -> workspaceId`
仅作只读适配、MS 未发 `documentToken` 前不得持久化；D-G 确认 per-session store
不得成为第二选择权威；D-H 确认 CommandRegistry 只读映射现有 toolId/dialog；
D-I 批准真栈 e2e 与性能预算口径；D-J 确认本 AIRR 不打开 Phase B/Gate。

---

## 1. 目标、用户证据与验收

### 1.1 用户问题 / 业务目标

当前“文档 = iModel、Part Studio = 一个 scope”的隐式结构使每加一个工作区类型
（Assembly/Drawing/Variable Studio/Imported/Derived）都必须改 Part Studio 路由、
页签、store、选择、对话框和 undo；同时在多 Part Studio 切换时，树/body/选择/
对话框/相机/undo 存在跨 scope 串扰风险（ADR-G2-03 §1 已记录）。本切片的目标不是
新增建模能力，而是先把“工作区身份、页签发现、会话宿主、选择域、命令入口”做成
可注册、可失败关闭、可回滚的运行时接缝，并用最小 stub 证明：

1. 加一个 gated 工作区类型不需要改 Part Studio 模块/路由核心；
2. per-session store / `SelectionDomain` 能隔离，不形成第二选择权威；
3. 选择契约只在 MS 解析出持久身份后才可能持久化，否则诚实 display-only；
4. 所有新路径都在 feature flag 后；关闭后与当前产品行为等价，且无新增网络/状态写。

### 1.2 用户证据与等级

本切片**不新增用户可见建模交互**，因此不引用新的 Onshape live 截图/DOM 作为
“交互正确性”证据；它使用的是契约/架构证据：

| 证据 | 等级 | 用途 |
|---|---|---|
| `TYPED-WORKSPACE-AND-SELECTION-CONTRACT-2026-12-06` §1–§8 | 设计建议（Proposed） | 身份分层、typed tab、host、selection、失败关闭规则 |
| `ADR-G2-03`（Proposed） | ADR 草案 | typed tab、旧 URL 兼容、WorkspaceModule stub 方向 |
| `ADR-MAP-03/06/07/09` | Owner 已签决策 + 契约方向（以签署记录为准） | ID-first/RefScope、Query/SelectionSpec、interface registry、command/undo 边界 |
| `VERTICAL-SLICE-1-CONTRACT` V0/§4.1 | 已签决策 D-01..D-12 下的切片设计 | `WorkspaceRoute`/`DocumentRef`/零写/domain 规则 |
| `AG1-PHASE-B-STATUS`（2026-12-06） | shared 纯单元自检证据 | `workspace.ts` 存在且自检通过，但明确不是产品/真栈证据 |
| 当前 web/viewer 源码 | 公开事实 | 路由、store、选择投影、视口、工具注册现状 |

**Gated Assembly tab 的 UI 证据：** 该 tab 只是“未实现能力”的诚实占位，不模仿
任何未采集的 Onshape Assembly 交互；只允许使用现有 iTwinUI 组件和现有能力引导
文案模式（`internal/capabilities.ts` 的 gated 姿态），不得自行设计装配面板。

### 1.3 可观察验收标准（A-01..A-10）

| ID | 验收标准 | 失败动作 |
|---|---|---|
| A-01 | 四个开关关闭（默认）时，旧 Part Studio URL/scope、树、选择、对话框、undo、保存/推送、视口渲染行为不变；无额外 RPC/IPC/WS。 | 停止；不得以“只是多一次读取”放行 |
| A-02 | 沙箱路由中的 gated Assembly tab 解析为 gated；不创建 BriefcaseConnection、不申请写租约、不注册写命令、不写任何 iModel/BIS/params；UI 明示 not-implemented。 | 移除 stub；修 module boundary |
| A-03 | 两个 fixture session 各自拥有独立的 per-session store 与 `SelectionDomain`；停用/销毁一个不影响另一个；无模块级全局 store 复用。 | 修 host key/生命周期 |
| A-04 | `CanvasSelection + resolved identity -> SelectionRef` 仅在 resolved 时成立；缺失/非法/kind 不匹配一律 display-only 或 rejected，并返回稳定诊断；无 `ownerBodyKey`/`topologyId`/`cacheId`/area/index/nearest 回退。 | 修 adapter；不得放行持久化 |
| A-05 | `store.canvas.selection` 仍是 Part Studio 唯一选择权威；`connection.selectionSet` 仍只做 body 级单向投影；子实体永不写入。 | 拒绝合并 |
| A-06 | CommandRegistry 只解析/映射现有 ribbon/dialog/toolId；不派发、不新增工具、不改变 write path；未知/未可用命令返回 gated/unsupported。 | 拒绝；不得形成第二注册表 |
| A-07 | 本切片不改 shared 导出、RPC/IPC、BIS/schema、`params`、`UserLabel`、版本引用；无数据迁移。 | 拆分为独立 ADR 切片 |
| A-08 | flags-off 的 Part Studio 与沙箱 gated 行为有真栈 e2e 证据；纯 jsdom 不得宣称完成。 | 记 `not-run`，不得 PASS |
| A-09 | 任一开关关闭可立即回到旧路径；无数据/身份降级回写。 | 修回滚；不得上线 |
| A-10 | 文档状态诚实：stub 不得写成 Assembly 可用；不得把“Owner 批准首切片”写成“已实现/已通过 Gate/Phase B/已发布”。 | 评审打回 |

**补充边界：** 即使沙箱 flags 打开，Part Studio 路由/模块也不加载 typed runtime；
真实 Part Studio 的 host/store/selection 接入属于后续独立切片（`SESSION_HOST_MODE`
enforce 前另立 AIRR），本 AIRR 不授权。

### 1.4 非目标（明确不做）

- 不实现 Assembly/Drawing/Variable Studio/Imported/Derived 的产品功能、求解器、
  HLR、BOM、PMI、工程图、mates、occurrence 变换、装配编辑或 basic assembly 功能；
  本切片只有 gated tab。
- 不实现 `listTabs` 服务端读面、legacy tab 服务端合成、`documentToken` 发放、
  NamingService/`PersistentRef` 生产解析、BIS schema/迁移；这些是 MS/HUB 侧依赖，
  不在本 AIRR 实现。
- 不实现完整多 tab 并发宿主、多视口、多文档分屏、多用户 presence/comments。
- 不实现版本 restore/compare/fork；不写 `versionRef`；Named Version 只沿用现有
  只读打开路径（G-H3）。
- 不修改 `PartStudioPage`/`PartStudioRoute`/`PartStudioTabs`/`usePartStudioStore`/
  `selection-authority.ts` 的产品行为；不把新 host 接入真实文档，除非后续独立
  `SESSION_HOST_MODE` 切片批准。
- 不新增外部依赖、不引入 appui `Workbench`/Frontstage、不新增渲染管线或装饰件。
- 不新增 shared 运行时模块、不把 host 状态协调器放进 `shared`（D-06 A）。
- 不修改已批准 ADR、不更新 Gate、不 commit/发布。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | 视口、连接、事务、选择集、标准工具 | `ScreenViewport`、`IModelApp.viewManager`、`BriefcaseConnection`、`BriefcaseTxns`、`SelectionSet` | `itwinjs-core/`（vendored，link: 消费） | 复用；本切片不改 |
| luban-cad/packages/editor | 第一方建模工具/标准编辑命令 | `@itwin/editor-*` 工具/`EditTools` | `luban-cad/packages/editor/` | 复用现有 toolId；本切片不改 |
| luban-cad/packages/viewer | 启动、视口、连接、选择适配 | `useViewport`、`useBriefcaseConnection`、`ensureEditTools`、`selection/modeling-selection-adapter.ts` | `luban-cad/packages/viewer/src/` | 复用；本切片只消费，不改生产代码 |
| luban-cad/packages/shared | 跨仓契约 | `src/modeling/workspace.ts`（typed workspace/selection）、`identity.ts`、`query.ts`、RPC 契约 | `luban-cad/packages/shared/src/modeling/` | 复用契约；不新增导出、不承载运行时 |
| luban-cad/apps/web | 路由、Part Studio 模块、store、命令入口 | `common/workspace`、`modules/part-studio`、`ribbon-registry`、`internal/capabilities` | `luban-cad/apps/web/src/` | 本 AIRR 主要影响面；新增隔离模块，不改 Part Studio |
| 私有 modeling-server | briefcase、FeatureOp、注册表、选择解析 | `listPartStudios`（v1.18 引入；AIRR 时点 `LubanFeatureRpcInterface` interfaceVersion 1.87.0；2026-12-07 当前 1.88.0）、`applyFeatureOp`、租约 | 私有仓；公开仓只消费契约 | 只消费契约；本切片不实现、不调用新方法 |
| 私有 webhook-agent | baseline/webhook | 不涉及 | — | 不适用 |
| imodel-native | native 几何 | 不涉及 | 私有仓 | 不适用 |
| imodelhub-services | Hub/版本/ACL | 现有 version open/readonly 路径 | 仓外服务 | 不改变 |
| 官方 clients/BisSchemas | REST/BIS | 不新增 | `docs/api-specs/*.json` | 不适用 |
| DanQing/参考项目 | 渲染 | 独立未接入 | — | 不适用 |
| iTwin appui `Workbench`/Frontstage | 应用壳 | **当前 web 无此实现** | — | 禁止在本切片新建 |
| `CommandRegistry` | 命令注册面 | **当前不存在** | — | 新建 web 内部只读注册面（非第二建模 API） |

---

## 3. 复用决策矩阵

### 3.1 路由、页签、发现

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 文档定位/旧 URL | web `WorkspaceRef`/`parseWorkspaceRef`/`useWorkspaceRef` | 旧 URL 完整 | **复用，不重命名**；新增 `WorkspaceRoute` 适配 | 旧 URL 零迁移；身份 vs 定位符分层 | MIT |
| 工作区身份 | shared `TypedWorkspaceRef`/`normalizeWorkspaceRef` | 契约完整，未接生产 | **复用**；web 不自行定义第二形状 | 单一身份契约 | MIT |
| Part Studio 列表 | shared `PartStudioInfo` + `LubanFeatureRpcInterface.listPartStudios`（v1.18 引入；AIRR 时点 interfaceVersion 1.87.0；2026-12-07 当前 1.88.0） | 当前唯一读面 | **复用**；仅作 legacy 适配输入 | 服务端已合成；web 不解析 `UserLabel` | MIT |
| Typed tab 目录 | shared `TabDirectory`/`LubanTab`/`validateLubanTabCollection` | 只有契约 | **新增客户端只读适配（Part Studio 子集）+ fixture**；生产 `listTabs` 等待 MS | 不能把客户端适配冒充服务端超集 | MIT |
| 页签 UI | `PartStudioTabs` | 当前 Part Studio 专用 | **本切片不改**；stub 走独立沙箱路由/组件 | 加 tab 不得改 Part Studio 模块 | MIT |
| 文档路由 | `PartStudioRoute`/`PartStudioPage` | B-model scope 解析 | **零改动** | 避免影响真实编辑路径 | MIT |

### 3.2 会话、store、选择、视口

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Part Studio 状态 | `usePartStudioStore`（模块级 zustand 单例） | 当前唯一编辑器状态 | **保持唯一权威；本切片不替换** | 换 store 是高风险迁移，另立切片 | MIT |
| 画布选择 | `CanvasSelection` + `store.canvas.selection` | 当前唯一选择权威 | **复用为 viewport pick DTO**；不新增第二权威 | P1-01；X-03 已关闭 | MIT |
| SelectionSet 投影 | `internal/selection-authority.ts`（`connection.selectionSet`） | body 级单向投影完整 | **复用，唯一写点**；host 只调用 | 防止双向桥复活；子实体永不写入 | MIT |
| 选择适配 | shared `adaptLegacyCanvasSelection` + viewer `modeling-selection-adapter.ts` | 两者均有测试，均未接生产 | **本切片只在沙箱/fixture 接一条链：CanvasSelection -> shared adapter -> SelectionRef**；不接 Part Studio、不接生产持久化；viewer adapter 保持现有 QuerySpec/refs 编译用途，不与 SelectionRef 适配并线接线；二者收敛列入 pre-enforce 清理 | 避免双 adapter/双权威（P1-01） | MIT |
| 视口 | viewer `useViewport` | 创建/取景/active-scope 过滤完整 | **复用**；`ViewportHost` 只做 web 侧组合包装 | 不建第二 viewport/渲染平台 | MIT |
| 连接 | viewer `useBriefcaseConnection` | 单连接/只读/版本目标完整 | **复用**；gated tab 不调用 | 单写者/单 briefcase | MIT |
| 撤销 | `useUndoRedo` + `BriefcaseTxns` | 标准通道 | **复用**；`SessionUndo` 只做当前 host 的能力/委托，不实现新 undo | P0-05/P0-10 | MIT |
| 相机 | `ScreenViewport`/现有页面持有 | 现有 | **首切片不裁决跨 tab 语义**；host 隔离，文档级共享另立决策 | 避免静默作用到错误 tab | MIT |

### 3.3 命令与 UI 壳

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 命令入口 | `ribbon/ribbon-registry.ts`（27 工具+44 子项）、`internal/capabilities.ts`、`CommandPalette`、`Onshape` 右键菜单 | 现有唯一入口数据源 | **复用**；`CommandRegistry` 只读解析映射，不派发 | 不新建第二工具注册表 | MIT |
| 标准工具 | `IModelApp.tools.run` + editor 标准基类 | 完整 | **复用现有 toolId** | P0-05 | MIT |
| 对话框 | `part-studio/dialogs/*` | 现有 | **复用**；CommandRegistry 只引用 `dialogId` | 不复制表单 | MIT |
| Workbench/Frontstage | 无 | 0 | **禁止新建** | 现有壳是 React 五区，不是 appui Workbench；引入需 ADR | — |
| iTwinUI | `@itwin/itwinui-react` | 现有 | **复用** | 不新增 UI 框架 | MIT |

### 3.4 新建项与理由

| 新建项 | 位置 | 为什么现有不满足 | 边界 |
|---|---|---|---|
| `workspace-runtime` 模块 | `luban-cad/apps/web/src/modules/workspace-runtime/`（新目录，非新包） | 现有 Part Studio 模块不能承载多 workspace host；shared 不能放运行时 | 只做宿主/注册/适配/诊断 |
| 沙箱路由 | `src/routes/WorkspaceRuntimePreviewRoute.tsx` + 路由注册（仅 flag） | 不能改 Part Studio 路由核心；需要隔离 UI 证明 gated tab | 不进入产品导航；flag 关闭不存在 |
| per-session store 工厂 | `workspace-runtime/session-store.ts` | 模块级 `usePartStudioStore` 不能多实例 | 仅 host 内使用；Part Studio 不接入 |
| `CommandRegistry`（web 内部） | `workspace-runtime/command-registry.ts` | 当前只有 ribbon 数据，无解析面；不能改 ribbon 派发 | 只读解析；不是建模 API；不跨仓导出 |
| `WorkspaceRegistry`/`WorkspaceModuleRuntime` | `workspace-runtime/registry.ts` | shared 只有 descriptor，无运行时注册 | 只注册 descriptor/createHost；不热插拔 |
| `SelectionDomain` builder | 直接复用 shared `makeSelectionDomain` | 已有 | 不新建第二实现 |

### 3.5 复用 / 扩展 / 禁止（汇总）

- **复用（不改行为）**：web 旧 `WorkspaceRef`/旧 URL；`listPartStudios`/`PartStudioInfo`；
  `PartStudioTabs`；`usePartStudioStore`；`CanvasSelection`；`selection-authority.ts`
  （SelectionSet 单向投影）；viewer `useViewport`/`useBriefcaseConnection`/selection
  adapter；editor 标准 toolId；ribbon/capabilities/CommandPalette；`BriefcaseTxns`/
  `useUndoRedo`；iTwin 渲染器。
- **扩展（additive、flag 后）**：shared `WorkspaceRoute`/`TypedWorkspaceRef`/
  `LubanTab`/`WorkspaceModule` descriptor/`SelectionRef`/`SelectionDomain` 的消费；
  web `workspace-runtime`（host/registry/session-store/domain/只读 CommandRegistry）；
  沙箱 gated Assembly tab；`PartStudioInfo -> LubanTab` legacy 只读适配。
- **禁止**：第二套模型库/渲染平台/建模 API/选择权威/undo；模块级“全局 host”；
  客户端 mint `documentToken`/`workspaceId`；把 `modelId`/`UserLabel`/`ecInstanceId`/
  `topologyId`/`cacheId` 当持久身份；回写 legacy 字段到 params/BIS；用
  `CommandRegistry` 直接派发写命令；新建 appui `Workbench`/Frontstage 壳；把运行时
  放回 `shared`；在本切片新增 RPC/schema/native/渲染管线。
- **viewer/editor 的“接入”定义**：本切片只消费 viewer 的既有 hooks 与 editor 的
  既有 toolId，不修改两包生产代码；任何需要改 viewer/editor 的方案都拆到独立
  AIRR，不在本切片“顺手做”。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 消费 shared `workspace.ts`；新增内部 `CommandDefinition`（不跨仓） | 无 | 无新 RPC/IPC | 单元 + 真栈 e2e；Part Studio 回归 | 随 web 构建；flag 默认 off |
| shared | **本切片不新增 shared 导出**；实现消费 AG1 shared modeling 契约（**AIRR 时点（2026-12-06）31 modules / 1018 tests；shared 全量 43 files / 1363 tests；2026-12-07 DOCS-CLEAN3 当前最终 modeling 34 files/1236、shared 47/1620**），工作树中的 shared 变更属 AG1 契约工作，不是本切片新增导出（若本切片需新增导出，另立 ADR + bump + 双端同发布） | 无（本切片） | 无（本切片） | 现有 shared 单元测试 + AG1 shared 全量（时点 43/1363；2026-12-07 DOCS-FINAL2 当前 47/1620、modeling 34/1236；46/1578 为历史）PASS | 不发布 |
| viewer | 无生产代码改动；现有 `useViewport`/`useBriefcaseConnection`/selection adapter 被 web 组合 | 无 | 无 | 现有测试 + web 集成测试 | 不发布 |
| editor | 无代码改动；只读引用现有 toolId | 无 | 无 | 现有测试 | 不发布 |
| itwinjs-core | 无改动 | 无 | 无 | 不适用 | 不发布 |
| imodel-native | 无改动 | 无 | 无 | 不适用 | 不发布 |
| modeling-server（私有） | 本 AIRR 只声明依赖：`documentToken`、`listTabs`/legacy 合成、resolved selection identity、ACL/canWrite | 无（不在本 AIRR） | 若新增 RPC 必须 ADR | 本 AIRR 不跑新 RPC | 不发布 |
| webhook-agent | 无 | 无 | 无 | 不适用 | 不发布 |
| hub / BFF | 无新端点/无新 DTO；BFF 不改 | 无 | 无 | 不适用 | 不发布 |
| DanQing | 不接入 | 无 | 无 | 不适用 | 不发布 |

**版本兼容矩阵：** 本切片不 bump `@luban-cad/shared`、`LubanFeatureRpcInterface`
（仍 1.87.0）、`LubanRpcInterface`（仍 1.1.0）、`LUBAN_IPC_INTERFACE_VERSION`
（仍 1.1.0）；不修改 `docs/architecture/contract-freeze.json`/
`docs/contracts/contract-bundle.json`。AIRR 记录时点集成工作树中的 shared AG1
变更曾使 modeling freeze/bundle 更新（sourceHash `5d96a8ce…`、bundle
`11b3cb59…`、`source.dirty=true`，均为历史）；2026-12-07 clean commit
`728ae63aab` 上 freeze 为 `c62d1a58…`、bundle 为 `a59829b6…`（clean，
ci/release PASS；未 push/未 release）。均不属于本切片新增导出，也不构成
本切片发布。若实施中发现
必须新增 shared 导出/命令契约/RPC，立即停止并另立 ADR，按 shared → backend →
web 同批发布。

**配对 PR：** 仅公开仓一个 PR（web 内部 + 文档 + 测试）；无 backend/native 配对。
**发布顺序：** 不发布；若未来发布，web 构建携带 flag 默认 off，后端无需同批。
**现有版本列车 drift：** 公开文档已记录源码 1.87.0 / 本地产物 1.86.0 / 已发布产物
1.85.0 的 interfaceVersion 差；本切片不新增/不调用新 RPC，**不修复也不宣称修复**
该 drift。E-01 只验证当前栈上的旧路径行为；不得把 E-01 写成“版本列车已对齐”。

**BFF 说明：** 当前 BFF 只做鉴权终止与透传；本切片不增加 `/api` 路由、不增加
REST DTO、不让 web 自造并行 Hub DTO（P0-07）。`documentToken`/`listTabs` 若未来
由 MS 提供，优先 RPC/IPC 契约，不走 BFF 自造 REST。

---

## 5. 数据、契约与迁移

### 5.1 身份分层（不新增、不改名）

沿用 shared `workspace.ts` 已冻结的契约版本
`TYPED_WORKSPACE_CONTRACT_VERSION = "map-typed-workspace-selection/2"`：

| 层 | 类型 | 本切片用途 | 禁止 |
|---|---|---|---|
| 路由 | web `WorkspaceRef` + shared `WorkspaceRoute` | 旧 URL 解析、可选 `tab/kind/version` 读入 | 把 `WorkspaceRef` 当身份；把 `modelId` 当 workspaceId |
| 文档身份 | shared `DocumentRef{documentToken,iModelId?}` | host/domain 的文档身份 | web 从 `iModelId` 派生 token |
| 工作区身份 | shared `TypedWorkspaceRef{workspaceId,kind,versionRef?}` | host/domain/selection 的 workspace 身份 | 用 `modelId`/`UserLabel`/数组下标当身份；同时写 `kind` 与 `workspaceKind` |
| 路由适配 | shared `WorkspaceRoute`/`normalizeWorkspaceRoute` | 旧 URL 缺 kind -> partStudio（诊断，不写回） | 强制重定向/迁移旧 URL |
| 选择 | shared `SelectionRef`/`SelectionDomain` | UI/session 选择引用；domainKey 分区 | 持久化未解析/未 pin 选择；写 `ownerBodyKey`/`topologyId`/`cacheId` |
| 路径 | shared `SelectionOccurrencePath` | Part Studio `[]`；Assembly fixture 非空 | 用显示序号/数组下标/名称当路径；把非空路径持久化 |
| 持久引用 | shared `PersistentRef`/`RefScope`（不在本切片产出） | 仅作未来适配目标 | 在本切片写 params/BIS |

### 5.2 契约使用与不新增

- 直接导入 `@luban-cad/shared` 的 `TypedWorkspaceRef`、`WorkspaceRoute`、
  `parseTypedWorkspaceRef`、`normalizeWorkspaceRef`、`parseLubanTab`、
  `validateLubanTabCollection`、`parseWorkspaceModule`、`SelectionRef`、
  `SelectionDomain`、`makeSelectionDomain`、`checkSelectionRefDomain`、
  `adaptLegacyCanvasSelection`、`selectionRefToPersistentRef`（仅诊断/负例，不写）。
- **不新增 shared 导出。** `CommandDefinition`/`WorkspaceSessionHost`/`ViewportHost`/
  `SessionUndo`/`WorkspaceRegistry` 先作为 web 内部运行时接口；它们没有跨仓消费者。
  若未来 AI agent/backend 需要，必须按 P0-07 提升到 shared 并 bump、双端同发布、
  更新 freeze/bundle。
- 不使用 `persistentRefToSelectionRef` 的生产路径（T1-AD P2：该反向适配器会丢失
  `mateConnector.ownerFeatureInstanceId`；本切片不依赖它）。
- **INT 澄清（2026-12-06）**：本切片消费的 `workspace.ts`/identity/query 等已在
  AG1 shared modeling 中实现（AIRR 时点 31 modules / 1018 tests；2026-12-07
  DOCS-CLEAN3 当前 34 files/1236 tests）；这不等同于本切片新增
  shared 导出或修改 shared 契约。设计时点“shared 无代码改动”的表述仅指本切片的
  export/bump 边界，不应被解读为集成工作树中的 shared 没有契约变更。

### 5.3 Legacy `CanvasSelection` 单向适配

只允许一条链：

```text
viewport pick (existing)
  -> CanvasSelection (store.canvas.selection, legacy view DTO)
  -> shared adaptLegacyCanvasSelection(legacy, resolved?)
       resolved = MS naming service 提供的 bodyKey/topologyRef/vertexRef/...
       - 无 resolved => display-only + selection/legacy-unresolved
       - 有 resolved => SelectionRef（可 session 使用）
  -> per-session selection store（按 domainKey）
  -> body 级投影仍只走 selection-authority.ts -> connection.selectionSet
```

规则：

1. 缺失/非法 resolved 一律 display-only 或 rejected；不得回退 `ownerBodyKey`/
   `topologyId`/`cacheId`/`id`。
2. `SelectionRef -> PersistentRef` 只在 `workspaceRef.versionRef` 或显式 scope
   `versionRef` pin 存在时允许；本切片不提供任何版本 pin，因此**所有选择均为
   session-only**，不得写入 params/BIS。
3. 反向显示投影（`projectSelectionRefForDisplay`）只产出 `displayOnly: true`
   描述符，不得回灌 `store.canvas.selection`/`selectionSet`。
4. 当前生产无 MS resolved identity，所以任何未来的 Part Studio shadow 适配预期
   结果为 `selection/legacy-unresolved`；这是**正确结果**，不是缺陷，不得用 legacy
   字段伪造 resolved。**本切片不把该适配接进 Part Studio**，只在沙箱/fixture 与
   单元测试中验证该结果；真实 Part Studio 接线属后续独立切片。

### 5.4 `PartStudioInfo -> LubanTab` legacy 只读适配

| 输入 | 输出 | 规则 |
|---|---|---|
| `PartStudioInfo.id` | `LubanTab.tabId` 与 `workspaceRef.workspaceId` | 显式映射；`workspaceId == tabId` 仅限 Part Studio 本切片；服务端 id 是稳定 id；不由 web mint；若不是 opaque id（纯数字/保留名）fail-closed，不伪造 workspaceId |
| `PartStudioInfo.name` | `LubanTab.name` | 直接透传 |
| `PartStudioInfo.order` | `LubanTab.order` | 直接透传；重复 order（legacy order 0）在 shadow 记 `workspace/duplicate-tab-order` 诊断，不静默重排 |
| `PartStudioInfo.defModelId/physModelId` | `LubanTab.modelSet` | 直接透传 |
| `physModelId === ''` | `health=damaged`；`capabilities.canOpen=false`；reason=damaged | 可见但不可打开；不得当可写 scope |
| 无 `documentToken` | `TabDirectory` 以 `DocumentLocator` 调用；domain/persistence 不建立 | 诊断 `workspace/document-token-missing` |
| canWrite | 适配器固定 `false`（client 不声明写能力） | 写门仍由现有 `canEdit`/后端租约决定；typed tab 视图不作为权限来源 |

该适配器只覆盖 Part Studio 子集，**不是 `listTabs` 实现**；双读一致性只有在 MS
提供 `listTabs` 后才可验收。不得在 web 端解析 `UserLabel` 前缀或自行合成类型。

### 5.5 Feature flags（构建期，默认关闭）

沿用仓库现有 `VITE_*` 构建期开关模式（`VITE_B_MODEL_ENABLED` 等）：

| 开关 | 允许值 | 默认 | 本切片行为 |
|---|---|---|---|
| `VITE_TYPED_TABS_MODE` | `off` / `dual` / `enforce` | `off` | 本切片仅实现 `off` 与沙箱中的只读 `dual` 诊断；`enforce` 不可用 |
| `VITE_SESSION_HOST_MODE` | `off` / `shadow` / `enforce` | `off` | 本切片 sandbox 可创建 fixture host；产品 Part Studio 不接入；`enforce` 不可用 |
| `VITE_SELECTION_REF_MODE` | `legacy` / `shadow` / `enforce` | `legacy` | 本切片只做 unit/adapter 诊断；`shadow` 不改变 Part Studio；`enforce` 不可用 |
| `VITE_COMMAND_REGISTRY_MODE` | `off` / `shadow` / `enforce` | `off` | 本切片只做 `shadow` 解析测试；`enforce` 不可用 |

规则：

1. 只接受精确字符串；非法值按默认/最保守处理并产生构建期/测试失败。
2. flags 关闭时不得加载沙箱路由、不得创建 host、不得 import 重副作用模块；Part
   Studio 模块不得引用 workspace-runtime 的生产代码。
3. 开关是回滚开关，不是永久双实现。`dual`/`shadow` 窗口必须有退出计划（见 §8）。

### 5.6 旧 URL / scope 兼容

- `parseWorkspaceRef`/`useWorkspaceRef` 保持旧签名与旧行为；`?model=` 仍是 Part
  Studio scope。
- 新 `WorkspaceRoute` 适配只在新沙箱路由使用；可选参数 `tab`/`kind`/`version`；
  缺 `kind` -> `partStudio` + `workspace/legacy-kind-defaulted` 诊断（不写回）；
  `head`/`latest` 版本文本 fail-closed（`workspace/version-not-resolvable`）。
- 不 404、不强制重定向、不迁移旧链接；旧文档不会被写入新 tab 记录。
- `listPartStudios` 仍是唯一 Part Studio 列表读面；typed tab 不进入产品导航。

### 5.7 数据/schema/迁移

- **无 schema/params/BIS 变更。** 不新增 tab 记录、不写 `JsonProperties`、不写
  `UserLabel`、不写 `versionRef`。
- 无旧数据 fixture 变更；沿用现有 Part Studio 列表 fixture。沙箱 tab 使用测试
  fixture（显式 typed tab 数据），不依赖 `UserLabel`。
- 无迁移，因此无迁移回滚；回滚是关闭 flag（回到旧代码路径）。

### 5.8 事务、租约、权限、安全与审计

- **事务边界**：本切片**不产生任何模型写**，不调用 `BriefcaseTxns`/`saveChanges`/
  `pushChanges`；gated tab 不创建 `BriefcaseConnection`，沙箱 host 也不保存/推送。
- **Undo/redo**：不新增 undo 栈/事务分组；`SessionUndo` 首切片只是只读能力报告；
  产品 undo 语义不变（push 后 native undo 不可用的诚实边界沿用现状）。
- **写租约**：不调用 `acquireWriteLease`；不创建第二个可写 briefcase；gated tab
  不占用写位。真实 Part Studio 租约仍由 `useEditorSession` 管理。
- **权限/ACL**：不新增权限判断/不移交 `canEdit`；typed `capabilities.canWrite` 不是
  授权来源，后端租约/ACL 仍是最终权威。沙箱不读取真实文档权限。
- **限流**：不新增网络端点/不增加 pick 频率；flags off 时零额外请求。
- **密钥/日志/审计**：不记录 token/密钥/私有路径；诊断为稳定 code + 无敏感值；
  不新增遥测/审计面。沙箱不调用 Hub/REST。

### 5.9 包/导入边界（P1-03/P0-07）

- `workspace-runtime` 只能依赖 `@luban-cad/shared`、`@luban-cad/viewer`、
  `@luban-cad/editor` 与 iTwin 官方包。
- 对 Part Studio 的依赖只允许**只读静态目录**：`ribbon/ribbon-registry.ts` 与
  `internal/capabilities.ts`（纯数据、无 store/无 hooks/无副作用），作为
  `CommandRegistry` 定义的输入；不得 import `PartStudioPage`、`stores/*`、
  `hooks/*`、`components/*`、`canvas/*` 或任何运行时状态。
- Part Studio 模块（`modules/part-studio/**`）在**任何 flag 状态下都不得 import**
  `modules/workspace-runtime/**`；沙箱路由用动态 import/懒加载隔离，确保“加工作区
  不改 Part Studio”可由依赖图验证。
- `workspace-runtime` 不得直接 import `usePartStudioStore`；需要 legacy 兼容时另立
  facade 切片。
- 不得在 `packages/viewer` 反向 import `apps/web`；viewer 仍只提供 hooks/纯函数。

---

## 6. 运行时设计（首个受控切片）

### 6.1 分层与数据流

```text
旧 Part Studio 路由（不改）
  /documents/:iTwinId/:iModelId?model=...  -> PartStudioPage（现状，flags off）

新沙箱路由（仅 VITE_TYPED_TABS_MODE != off 或测试挂载）
  /documents/:iTwinId/:iModelId/workspace-runtime-preview
    -> WorkspaceRuntimePreviewPage
    -> WorkspaceRegistry
         partStudio descriptor（复用 legacy 能力，canOpen=true，但只读预览）
         assembly descriptor（gated：canOpen=false，canWrite=false，reason）
    -> FixtureTabDirectory 或 LegacyPartStudioTabDirectory（只读）
    -> 选择 tab
         assembly -> resolution=gated -> 不创建 host/连接/命令
         partStudio -> DocumentSessionHost(fixture document/workspace)
             -> per-session store（domainKey 分区）
             -> SelectionDomain（mode=model，occurrencePath=[]）
             -> ViewportHost（本切片不 attach 真实连接；仅接口占位/诊断）
             -> CommandRegistry（只读 resolve）
             -> SessionUndo（只读 capability；不实现 undo）
```

### 6.2 `DocumentSessionHost`

- 本切片的 web 运行时命名；对应契约文档中的 `WorkspaceSessionHost` 概念，但本
  AIRR 不把它提升为共享契约（见 §5.2）。
- **key**：`(documentToken, workspaceId, versionRef?, sessionId, viewportId?)`；一个
  active host；同一时刻最多一个可写 host（本切片没有可写 host）。
- **必须**：host 不读写模块级 `usePartStudioStore`；host 内的 per-session store
  只属于该 host；`deactivate()` 后旧 host 不能提交/投影；`dispose()` 释放 store、
  订阅、诊断。
- **禁止**：全局单例 host；跨 host 共享 store；用 host 绕过 BriefcaseTxns/租约；
  在 host 内重建第二套命令派发/undo。
- 本切片 host 只用于 fixture/sandbox；真实 Part Studio 不创建 host。

### 6.3 `WorkspaceRegistry` 与 `WorkspaceModuleRuntime`

- registry 维护 `WorkspaceKind -> WorkspaceModule` descriptor；所有 descriptor 必须
  通过 shared `parseWorkspaceModule` 校验。registry 只是静态 descriptor 目录，不含
  文档数据；`TabDirectory` 实例必须按文档创建、随 changeset/tab 变更失效，不得成为
  全局单例或跨文档复用。
- `partStudio` descriptor：`canCreate/canOpen/canWrite` 不改变现有产品写门；在
  registry 中只表达“已实现的工作区类型”，实际打开仍走旧 Part Studio 路径。
- `assembly` descriptor：`canOpen=false`、`canWrite=false`、`reason="not-implemented"`、
  `mount.host="none"`、`mount.requiresBriefcaseConnection=false`、`toolset.writePath=
  "readOnly"`、`undoPolicy="none"`。gated 模块不得创建连接或可写空工作区。
- `WorkspaceModuleRuntime.createHost(ctx)` 只在 Part Studio/sandbox 实现；Assembly
  返回 `workspace/not-implemented`，不返回“空 host”。
- 不实现插件加载/热插拔/动态 import；模块在编译期注册。

### 6.4 per-session store

- 使用工厂 `createWorkspaceSessionStore(domainKey)`，每个 host 一个实例；key 包含
  `domainKey`；不得使用模块级 `create(...)` 单例。
- 首切片 store 只有只读/诊断状态：`hostState`、`domainKey`、`selectionRefs`
  （只读投影）、`diagnostics`；不持有树/body/对话框/相机/undo 业务状态。
- Part Studio 的 legacy store 仍是生产权威；本切片不迁移其切片，不写回。
- 后续 `SESSION_HOST_MODE` 切片才允许将 `usePartStudioStore` 变成 host 的兼容
  facade；该迁移必须另有 AIRR/ADR，不能由本切片顺手做。

### 6.5 `SelectionDomain`

- 使用 shared `makeSelectionDomain`；字段：`DocumentRef`、`TypedWorkspaceRef`、
  `occurrencePath`、`mode`、`sessionId`、可选 `configContext`；`domainKey` 由
  shared 规范化 sha256 生成。
- 首切片 mode 仅为 `model`；`sketchEdit`/`drawingSheet` 不接线。Part Studio 的
  occurrencePath 必须 `[]`；Assembly fixture 才使用非空路径（不持久化）。
- 选择 store 按 `domainKey` 分区；host 激活时设置 active domain；`deactivate()`
  清空 active domain，旧 domain 的引用不得进入新 host 的命令/提交。
- 无 `documentToken` 时**不创建 domain**（`workspace/document-token-missing`）；
  不得用 `iModelId` 派生 token，也不得用 `modelId` 冒充 workspaceId。
- `checkSelectionRefDomain` 在命令/提交边界重新校验；本切片只做诊断测试，不接写。

### 6.6 `ViewportHost`

- 接口只做视图组合：`attach/detach`、`connection?: BriefcaseConnection`、body 级
  `selectionSet` 投影委托；不持有 feature 树/对话框/命令/undo 业务状态。
- 实现只包装现有 `useViewport` + `useBriefcaseConnection`；不创建第二个
  `ScreenViewport`、不另起渲染循环、不新增装饰件。
- gated Assembly 不创建 connection/viewport；沙箱 Part Studio host 可以不 attach
  真实连接，仅验证生命周期。
- `connection.selectionSet` 仍只经 `selection-authority.ts` 写入；`ViewportHost`
  不得直接调用 `selectionSet.replace/emptyAll`。

### 6.7 `CommandRegistry`

- 只读注册面；定义来自现有 `ribbon-registry.ts` + `internal/capabilities.ts` +
  现有对话框/工具注册，不复制参数 schema、不成为第二 feature registry（与
  ADR-MAP-07 interface registry 的边界）。
- 每个 `CommandDefinition` 至少：`commandId`（稳定，UI/快捷键/AI 共用）、现有
  `toolId`/`dialogId`、`workspaceKinds`、`selection`（用现有
  `selectionSpecFromExistingSelection` 可映射的 spec）、`writePath`
  （`featureOp|editTools|sketchEdit|readOnly`）、`undoPolicy`、`agent`（仅字段）。
- `resolve(commandId, domain)` 只返回 `available|gated|unsupported`；`off` 模式下
  不参与派发；`shadow` 模式下与现有 ribbon 并行解析，但**不改变点击路径**。
- 禁止：新增 toolId、把 CommandRegistry 当建模 API、在 registry 内直接执行
  FeatureOp/EditTools、建立第二 undo 分组、让 AI 绕过现有 toolId。
- 未知/未注册命令返回结构化诊断，不得静默 no-op/假成功。

### 6.8 `SessionUndo`

- 仅 `canUndo/canRedo/undo/redo` 的委托接口，底层必须是现有 `useUndoRedo`/
  `BriefcaseTxns`；本切片不实现任何 undo 栈、不创建新事务分组。
- 首切片 host 只报告能力（gated 无 undo）；不接真实 session undo；产品 undo 不变。
- push/版本打开清 native undo 的边界沿用现有行为；不得伪造跨 push undo。

### 6.9 单写者 Part Studio 与基本装配边界（D-09 A）

- 本切片维持单写者 Part Studio；不存在第二个可写连接/租约。
- “基本装配”在本切片仅为 gated stub，不含 occurrence、mates、BOM、装配编辑；
  任何“可打开 Assembly”的行为都视为失败。
- 不实现完整 Assembly/Drawing；`D-09 B`（Onshape 全量）未采纳，不得引用本切片
  论证全量能力。

### 6.10 性能与渲染边界（P1-05）

- 不新增渲染路径/材质/灯光/shader/装饰件；仍然只使用 iTwin 默认渲染与现有
  `useViewport` 基线；新 UI 只用现有 iTwinUI/能力引导样式。
- flags off 时不能新增每一帧/每一次 hover/pick 工作；沙箱只读解析不得造成产品
  路径的重复订阅。
- 不在本切片承诺交互/生产性能；预算见 §7.4，测量前只记 `not-run`。

---

## 7. 测试与证据计划（P1-06）

> 全部 `not-run`。执行后必须回填真实命令、commit、contract bundle、case 结果；
> 不得把本表写成通过。触碰 iModel/RPC/schema/工具事务的改动必须有真栈证据；
> jsdom-only 不得宣称完成。

### 7.1 单元 / jsdom（允许）

| ID | 场景 | 期望 |
|---|---|---|
| U-01 | `normalizeWorkspaceRoute`：缺 kind、旧 `modelId`、`head/latest`、未知 kind | 缺省 partStudio + 诊断；head 失败；未知 kind 结构化失败 |
| U-02 | `parseWorkspaceModule` 校验 Part Studio/Assembly descriptor | Assembly gated 合法；canWrite⇒canOpen；requiresBriefcaseConnection 与 gated 冲突拒绝 |
| U-03 | `WorkspaceRegistry` 注册/查找/重复/未知 kind | 单一 descriptor；未知返回 unsupported；不创建 host |
| U-04 | `PartStudioInfo -> LubanTab` legacy 适配 | id/name/order/modelSet 一致；damaged 可见不可开；不解析 UserLabel；重复 order 诊断；不写回 |
| U-05 | per-session store 两 host 隔离 + dispose | 状态不共享；dispose 后 set 无效；无模块级单例 |
| U-06 | `makeSelectionDomain`/`checkSelectionRefDomain` | domainKey 稳定；document/workspace/version/path 不匹配均失败；Assembly fixture 非空路径；Part Studio 非空路径拒绝 |
| U-07 | `adaptLegacyCanvasSelection` 全 kind/全负例 | 无 resolved=display-only；非法 id/kind 不匹配拒绝；`ownerBodyKey/topologyId/cacheId` 不进入 ref；非空 occurrence 不可持久化；无版本 pin 时 `persistable:false` |
| U-08 | `CommandRegistry` 映射与 resolve | 现有 toolId/dialog 映射；未知/gated/unsupported 结构化；不派发、不新增 toolId |
| U-09 | 四个 flags 缺省/非法值 | 默认 off/legacy；非法值最保守；flags off 时不加载沙箱模块 |
| U-10 | `PartStudioPage`/`PartStudioTabs` 在 flags off 下的渲染 | 与现有快照/结构测试一致；不引用 workspace-runtime |
| U-11 | gated Assembly tab fixture | 解析 gated；不渲染可写控件；不调用连接/命令/租约 mock |
| U-12 | `WorkspaceRoute` 适配旧 URL 新参数 | 旧参数默认；新参数只读；不回写 URL |

**选择身份专项（unit）：** 覆盖 body/part/face/edge/vertex/feature/sketchEntity/
sketchVertex/region/mateConnector 的必填字段与 kind 白名单；覆盖
`selection/legacy-unresolved`、`selection/identity-kind-mismatch`、
`selection/unsupported-selection-kind`、`selection/unsupported-persistent-occurrence`、
`selection/version-unpinned`。不得使用 nearest/area/index/centroid。

### 7.2 StandaloneDb

本切片不改 BIS/schema/params/迁移，**不需要 StandaloneDb 证据**；若实施中触碰
任何 schema/持久化，立即升级为独立 ADR/AIRR 并补 StandaloneDb。

### 7.3 真栈 e2e（需要真实 MS/Hub/Postgres/Azurite + 独立 web）

| ID | 场景 | 期望 |
|---|---|---|
| E-01 | flags 全关，旧 Part Studio URL/scope | 打开同一 scope；树/选择/工具/undo/保存行为与基线一致；无新增 RPC/IPC/WS 请求 |
| E-02 | 沙箱路由 + gated Assembly tab | 显示 not-implemented；无 BriefcaseConnection/连接日志/写租约/写命令；零模型写 |
| E-03 | 沙箱 Part Studio fixture host | 产生 domainKey；store 与选择只读；不触碰真实 Part Studio store；关闭/dispose 后无残留 |
| E-04 | 沙箱 fixture 拾取 + LEGACY adapter 诊断（`SELECTION_REF_MODE=shadow`） | 无 MS resolved identity 时 display-only + `selection/legacy-unresolved`；不写 params；`selectionSet` 投影不变。真实 Part Studio 接线不在本切片，不跑 / 不宣称 |
| E-05 | `COMMAND_REGISTRY_MODE=shadow` | 现有 ribbon 点击行为不变；registry 只解析；无额外建模 RPC |
| E-06 | 失败注入 | 缺 documentToken -> 不建 domain；未知 kind -> gated/unsupported；重复 order -> 诊断；host 激活竞态 -> 零写 |
| E-07 | 回滚开关 | 关闭各 flag 后刷新，回到旧路径；无数据/身份回写 |
| E-08 | 禁止证据 | jsdom-only/harness PASS 不得替代 E-01/E-02/E-04；无真实 Stack 则记 `blocked-not-run` |

**真栈判定：** 任何声称“Part Studio 行为不变”的结论、任何涉及
BriefcaseConnection/selectionSet/FeatureOp/undo/save/push 的验证，必须真栈。沙箱
gated tab 的“无连接”可先用 mock 单测，但产品级无连接/无写入仍需真栈网络/日志
证据。

### 7.4 性能 / 选择身份 / 视觉

- **性能预算（TBD-OWNER）**：flags off 时零额外 RPC/IPC、零额外 tile 请求、零额外
  重建/save、零额外 draw call、零新增装饰件；pick/hover 路径不增加每次选择的服务端
  调用；SelectionRef 映射为纯 CPU，预算由 Owner 定（建议单条 < 1 ms，仅测不设门）。
- **规模测试**：现有大模型/多 Part Studio fixture 下，flags off 首屏与切换不得
  回归；沙箱 host 只做 N 个 fixture session 的创建/销毁泄漏测试。
- **视觉**：不新增建模视觉；gated tab/沙箱页只做基本结构截图，不作 Onshape 对齐
  声明。无 shader/渲染管线变更，无需视觉基线。
- **选择身份**：不以 geometry/area/index 作为 oracle；以 ref 字段、诊断码、
  `persistable` 标志为断言。

---

## 8. 回滚、兼容、风险

### 8.1 回滚

| 开关/层 | 关闭后行为 |
|---|---|
| `VITE_TYPED_TABS_MODE=off` | 沙箱路由不注册；无 typed tab 读取；Part Studio 只用 `listPartStudios` |
| `VITE_SESSION_HOST_MODE=off` | 不创建 host；旧全局 store/单连接不变 |
| `VITE_SELECTION_REF_MODE=legacy` | 只用 `CanvasSelection`；SelectionRef 只做测试/诊断；不写新引用 |
| `VITE_COMMAND_REGISTRY_MODE=off` | 旧 ribbon/CommandPalette 派发；registry 不加载/不派发 |

回滚不得：删除旧路由/旧列表；改写旧 URL；把只读版本变可写；把已写 `SelectionRef`
降级回 legacy 并回写；创建第二套选择/undo 权威；要求旧文档迁移。

### 8.2 风险与缓解

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R-01 | per-session store 成为第二选择权威 | 双权威/undo 不可推理（X-03 回归） | 本切片 host store 只读；Part Studio 不接入；`selection-authority.ts` 仍是唯一 selectionSet 写点 |
| R-02 | 两套选择 adapter 重叠 | P1-01 违规、行为分叉 | 只允许一条链：shared `adaptLegacyCanvasSelection` 产 SelectionRef；viewer adapter 暂不接生产；pre-enforce 清理重叠 |
| R-03 | 客户端 mint documentToken/workspaceId | 身份伪造/跨文档串扰 | 只接受服务端/ fixture 提供的 token/id；缺失即 fail-closed；禁止 `iModelId` 派生 |
| R-04 | 改 Part Studio 路由/页签导致回归 | 生产编辑链断裂 | 零改动；stub 独立沙箱；flags off 不加载 |
| R-05 | gated tab 被误认为可打开空工作区 | 假成功/数据缺失 | `canOpen=false`+reason；不创建 host/connection；UI 明示 |
| R-06 | duplicate order/damaged 旧数据 | 列表校验失败 | shadow 诊断不 enforce；`physModelId=''` 标 damaged；pre-enforce 另定策略 |
| R-07 | 开关长期 dual/shadow 变成永久双实现 | 债务 | 每个开关有退出标准与期限；超期登记 P1 例外 |
| R-08 | CommandRegistry 变成第二建模 API | P0-05 违规 | 只读映射现有 toolId/dialog；禁止执行/新增 toolId |
| R-09 | 无 documentToken 仍尝试持久化选择 | 写错 scope | `selection/version-unpinned`/`workspace/document-token-missing` fail-closed；本切片零持久化 |
| R-10 | shared 运行时回潮（D-06 A） | 包边界破坏 | 运行时只在 web；shared 不新增导出；改动即停 |
| R-11 | 沙箱路由泄漏到生产导航 | 用户看到未实现能力 | flag 关闭即不存在；生产路由不引用；文档不宣称 |
| R-12 | 相机/undo 跨 tab 静默共享 | 错误操作 | 本切片不裁决最终语义；host 隔离；不接产品 |

### 8.3 P0 例外

**本切片不申请 P0 例外。** 不新增第二建模 API、不改事务/undo、不改 schema/BIS、
不新增 RPC/native/渲染管线。若实施中发现需要以下任一项，**停止并另立 ADR/Owner
签字**：

- 新增 `listTabs`/`resolveSelection` RPC 或 IPC；
- 写 `documentToken`/`workspaceId`/`SelectionRef` 到 BIS/params；
- 让 CommandRegistry 直接派发写路径；
- 在 `shared` 放运行时状态协调器；
- 多可写 host 或第二 undo。

### 8.4 P1 双路径窗口

`dual/shadow` 是迁移窗口，不是永久实现。退出标准：

- `TYPED_TABS`：MS `listTabs` 可用且与 `listPartStudios` 双读一致，旧客户端迁移
  证据齐全后 enforce；
- `SESSION_HOST`：Part Studio host 的树/选择/对话框/相机/undo 隔离与回归证据齐全，
  `usePartStudioStore` facade 方案另行批准；
- `SELECTION_REF`：MS resolved identity 与版本 pin 可用，adapter 重叠清理完成；
- `COMMAND_REGISTRY`：现有入口全部映射且 AI agent 复用同一 commandId，无第二派发。

未达标准前只能保持 shadow，且必须在能力账本/例外中登记期限；到期未收敛按 P1
例外处理。

### 8.5 发布/产物

本切片不发布、不生成镜像、不改 `contract bundle`；无 provenance 变更。若未来
随 web 发布，flag 默认 off，回滚=重新构建/部署旧 web；无数据回滚。

---

## 9. Gate、Phase B 与评审结论

### 9.1 Gate / Phase B 门禁

- **本文签署时点：ADR-MAP-15 为 Draft/Pending Owner approval；四份 AG1 AIRR
  未批准。它们已于 2026-12-06 由 Owner 另行批准（OD-01..OD-05），见
  `AG1-OWNER-DECISION-PACKET-2026-12-06.md`。** 批准后 Phase B 仍按
  `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` 逐域执行；D-12 仍只是登记立场，
  **不因另行批准变成 Phase B 一次性开关**。
- 本 AIRR 不依赖 sketch schema/求解器变更。Owner 2026-12-06 已批准本 AIRR
  并授权实现仅限首切片（D-A..D-J）；该授权不打开 Phase B、不改变 Phase B 门禁，
  也不构成对 ADR-MAP-15/四份 AG1 AIRR 的批准（它们由同日 OD-01..OD-05 另行批准）。
- 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release**
  （证据/状态以 `docs/README.md` 索引与能力账本为准，本文件不更新 Gate）。
- 本 AIRR 不替代 ADR-G2-03 的 ARB 签字，不替代 ADR-MAP-03/06/07/09 的批准程序。

### 9.2 评审检查表（按 AIRR 模板）

| 项 | 结论 |
|---|---|
| 复用矩阵完成 | 是（§3） |
| 跨仓影响明确 | 是（§4） |
| P0 例外已登记 | 否，不需要（§8.3） |
| ADR | 本切片不需要新 ADR；新增 RPC/schema/shared 导出时另立 |
| 测试/回滚计划 | 是（§7/§8） |
| 文档索引/能力账本 | 批准/合并时同 PR 更新 `docs/README.md`；本文件不作“已入索引”声明 |
| Owner 签字 | **chenjinxian / Approved 2026-12-06（D-A..D-J 按推荐）** |
| ARB | **owner-acting（非独立意见）/ 2026-12-06 / 同 Owner** |
| 结论 | **Approved for first slice（仅受控沙箱切片；不打开 Gate/Phase B）** |

### 9.3 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-06 | **Approved for first slice（D-A..D-J 按推荐；D-I 性能预算后补）** |
| ARB | owner-acting（非独立意见） | 2026-12-06 | 同 Owner |
| Legal（ACIS/GPL/STEP/healing/TrueForm） | 待独立结论 | — | 未签；许可项保持 blocked |

**批准边界：** 本签字仅授权受控沙箱切片实现（D-A..D-J），不打开 Phase B、不改变
G0/G1/Stage 1、不构成实现完成/真栈证据/发布；本文签署时点 ADR-MAP-15 与四份
AG1 AIRR 仍未批准，它们已于 2026-12-06 由 Owner 另行批准（本 AIRR 状态不变）。

---

## 10. Open Questions（不因 D-01..D-12 签署自动解决）

| ID | 问题 | 影响 | 未决时 |
|---|---|---|---|
| OQ-01 | 服务端在哪个响应返回 `documentToken`？格式/生命周期/与 iModelId 的关系？ | Part Studio `SelectionDomain`、持久化选择 | 无 token 不建 domain；选择仅 display-only |
| OQ-02 | `listTabs`/legacy tab 合成由私有 MS 何时实现？是否允许客户端 `PartStudioInfo -> LubanTab` 作为双读窗口适配？ | typed tab 产品化 | 本切片只用 fixture/子集适配；不宣称 listTabs |
| OQ-03 | `PartStudioInfo.id` 是否跨 rename/历史/重开稳定，可作 `workspaceId`？ | legacy 适配的身份正确性 | 只作只读适配；MS 确认前不持久化 |
| OQ-04 | `WorkspaceSessionHost`/`ViewportHost`/`CommandRegistry` 的接口放 web、viewer 还是 shared？ | 包边界/契约版本 | 本切片全部放 web 内部；不新增 shared 导出 |
| OQ-05 | gated Assembly stub 是仅沙箱/测试 fixture，还是允许产品导航可见？ | 用户预期/证据范围 | 建议仅沙箱；Owner 决策 |
| OQ-06 | flags 构建期还是运行期？现有仓库是 `VITE_*`；运行期开关需要部署/配置面。 | 回滚/运维 | 本切片用构建期；运行期另立 ADR |
| OQ-07 | `usePartStudioStore` 何时变成 host facade？相机/undo 是 per-tab 还是 document 级？ | 状态迁移/UX | 本切片不迁移、不裁决；另立 SESSION_HOST AIRR |
| OQ-08 | CommandRegistry 是否需要进入 shared/agent 契约？与 ADR-MAP-07 interface registry 的冻结边界？ | P0-07 契约/版本 | 本切片只读 web 内部；跨仓前另立 ADR |
| OQ-09 | legacy 数据重复 `order`（0）和 damaged scope 在 enforce 前如何处理？ | 列表校验/兼容 | shadow 诊断；enforce 前定策略 |
| OQ-10 | 是否需要真栈 e2e 的“零额外网络请求”断言工具（WebSocket/RPC 计数）？ | 证据强度 | 先以现有日志/代理计数；不足则补测试设施 |
| OQ-11 | 性能预算（selection mapping、pick/hover、首屏）由谁定？ | 发布级声明 | 本切片不设硬门；只测不宣称 |
| OQ-12 | `workspaceKind` deprecated/`WorkspaceRef` shared 版本 bump 的时间窗口？ | 契约迁移 | 本切片不写新字段；bump 另立 ADR |
| OQ-13 | 两套 selection adapter 的最终收敛方案（shared workspace adapter vs viewer adapter） | P1-01 | 本切片沙箱只接 shared；viewer adapter 保持测试；pre-enforce 清理 |
| OQ-14 | 沙箱路由是否允许在开发构建中出现，生产构建是否完全剔除？ | 泄漏风险 | 建议仅非生产构建/测试挂载 |

---

## 11. 需要 Owner 决策项（推荐解）

> **Owner 2026-12-06 按下表推荐全部批准 D-A..D-J；D-I 性能预算后补；D-J 不打开
> Phase B/Gate。** 批准仅限本 AIRR 首切片实现授权，不构成实现完成/真栈证据/发布；
> 本文签署时点 ADR-MAP-15 与四份 AG1 AIRR 仍未批准（已于 2026-12-06 另行批准）。
> 下表技术内容未因批准改动。

| ID | 决策 | 推荐 | 不批准的后果 |
|---|---|---|---|
| D-A | 首切片范围：惰性 runtime + fixture gated Assembly tab + per-session store/SelectionDomain；Part Studio 零改动 | **批准** | 本 AIRR 不进入实现 |
| D-B | 四个 `VITE_*` 开关命名/默认值（§5.5） | **按表批准**；默认 off/legacy | 无法安全回滚；退回设计 |
| D-C | 本切片不新增 shared 导出、不 bump 契约、不改 freeze/bundle | **批准** | 若必须修改，另立 ADR 并配对发布 |
| D-D | Gated Assembly stub 可见性 | **仅沙箱/测试 fixture，不进入生产导航** | 需要产品级证据与 UX 决策 |
| D-E | `DocumentSessionHost` 的 owner 与 key | **web `workspace-runtime` 所有；key 按 §6.2** | host 归属不清，禁止实现 |
| D-F | `PartStudioInfo.id -> workspaceId` 的 legacy 只读映射 | **仅 shadow/诊断；MS 确认与 documentToken 前不持久化** | 身份风险；必须改用服务端映射 |
| D-G | per-session store 与 `store.canvas.selection` 的关系 | **Part Studio legacy store 保持唯一权威；host store 只读且不接入产品** | P1-01/X-03 回归风险 |
| D-H | CommandRegistry 边界 | **只读映射现有 toolId/dialog，不派发、不新增 toolId** | P0-05 风险 |
| D-I | 真栈 e2e 与性能预算口径 | **批准 §7.3 必跑项；性能预算由 Owner 后补** | 只能记 `not-run`，不得宣称完成 |
| D-J | Phase B / Gate | **确认本 AIRR 不打开 Phase B、不改变 G0/G1/Stage 1** | 不得实现/发布 |

---

## 12. 不宣称

- 设计时点不宣称本 AIRR 已实现、已测试、已冻结；设计时点所有实现/测试状态均为
  `not-run`。2026-12-06 INT 补充（§14）记录工作树实现与 10 files / 62 unit/jsdom
  tests；N9C 随后在隔离栈运行最终版 E-01..E-07（结果见 §14.5，其中
  E-04/E-06/E-07 为部分覆盖），不构成生产/发布证据。Owner 2026-12-06 批准仅限
  首切片（D-A..D-J），不等于实现完成、Gate/Phase B 或发布。
- 不宣称 `LubanTab`/`TabDirectory`/`listTabs`/`WorkspaceModule`/
  `WorkspaceSessionHost`/`SelectionRef`/`SelectionDomain`/`CommandRegistry` 已实现
  或已接生产。
- 不宣称 gated Assembly tab 是 Assembly 功能；它只是 not-implemented 占位，不是
  可打开工作区。
- 不宣称 typed tab、per-session store、selection adapter 已接产品；当前
  `modeling-selection-adapter` 仍只是测试覆盖，不是生产选择权威。
- 不宣称 `documentToken`/`workspaceId` 已由服务端返回；不宣称版本引用可用；
  G1 D5 仅部分证据，D3/D6/D7/D8 未闭环。
- 不宣称多 tab 相机/undo 语义已裁决；不宣称多文档/多用户/HA/DR/商业就绪。
- 不宣称 G0/G1/Stage 1/G2/G3 有任何变化；不宣称 Phase B 开工；不宣称发布。
- 不宣称本 AIRR 替代 ADR-G2-03 的批准程序；ADR-MAP-15 与四份 AG1 AIRR 已于
  2026-12-06 由 Owner 另行批准，但本 AIRR 不替代其独立批准程序与实施门。
- 不宣称 Onshape parity、122 接口、53 op、13 实体等覆盖；本切片不新增建模能力。

---

## 13. 参考（公开）

- `docs/architecture/AIRR-TEMPLATE.md`
- `docs/DEVELOPMENT-RULES.md`
- `docs/architecture/TYPED-WORKSPACE-AND-SELECTION-CONTRACT-2026-12-06.md`
- `docs/architecture/ADR-G2-03-typed-workspace-tabs.md`
- `docs/architecture/ADR-G2-04-session-command-undo-ownership.md`
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/VERTICAL-SLICE-1-CONTRACT-2026-12-06.md`
- `docs/architecture/AG1-PHASE-B-STATUS-2026-12-06.md`
- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`
- `luban-cad/packages/shared/src/modeling/workspace.ts`
- `luban-cad/packages/shared/src/modeling/identity.ts`
- `luban-cad/packages/viewer/src/selection/modeling-selection-adapter.ts`
- `luban-cad/packages/viewer/src/viewport/use-viewport.ts`
- `luban-cad/packages/viewer/src/connection/use-briefcase-connection.ts`
- `luban-cad/apps/web/src/common/workspace/workspace-ref.ts`
- `luban-cad/apps/web/src/common/workspace/use-workspace-ref.ts`
- `luban-cad/apps/web/src/modules/part-studio/PartStudioPage.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioTabs.tsx`
- `luban-cad/apps/web/src/modules/part-studio/stores/use-part-studio-store.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/selection-authority.ts`
- `luban-cad/apps/web/src/modules/part-studio/ribbon/ribbon-registry.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/capabilities.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useEditorSession.ts`
- `luban-cad/apps/web/src/modules/part-studio/hooks/usePartStudios.ts`

---

*本文 Owner approved for first slice（2026-12-06；D-A..D-J 按推荐）。设计时点
implementation not-run；2026-12-06 INT 工作树实现 + 62 unit/jsdom tests；N9C
在隔离栈运行最终版 E-01..E-07（§14.5；E-04/E-06/E-07 部分覆盖）。
批准不打开 Gate/Phase B，不构成发布。*

---

## 14. 2026-12-06 INT 实现/证据补充（addendum）

> 本节只追加工作树实现与测试事实；不改变 §1–§12 的批准边界、不宣称真栈通过、
> 不打开 Phase B/Gate、不构成发布。

### 14.1 已实现（工作树；首个受控沙箱切片）

- 新增 web 内部模块 `luban-cad/apps/web/src/modules/workspace-runtime/`：
  `flags.ts`、`session-host.ts`、`session-store.ts`、`selection.ts`、
  `viewport-host.ts`、`command-registry.ts`、`registry.ts`、`tab-directory.ts`、
  `legacy-tabs.ts`、`diagnostics.ts`、`fixture.ts`、`preview-route.tsx`、
  `WorkspaceRuntimePreviewPage.tsx`、`index.ts`；以及
  `luban-cad/apps/web/src/routes/WorkspaceRuntimePreviewRoute.tsx` 与
  `src/config/routes.tsx` 的受控挂载。
- 运行时依赖 AG1 shared modeling 契约（`workspace.ts`、`identity.ts`、`query.ts`
  等），不新增 shared 导出；Part Studio 路由/store/选择/undo/对话框/视口未改为
  该运行时。
- 四个 `VITE_*` 开关默认 off/legacy；沙箱路由只在受控/非生产路径暴露。
- 未新增 RPC/IPC、BIS/schema、`documentToken` 发放面或 shared 运行时类型。

### 14.2 已运行测试（工作树；非真栈）

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/workspace-runtime`（`apps/web`） | **10 files / 62 tests PASS**，exit 0 |
| `corepack pnpm@10 run test`（`apps/web` 全量） | **195 files / 3087 tests PASS**，exit 0（jsdom canvas `getContext` 提示为既有噪声） |
| `corepack pnpm@10 exec tsc --noEmit`（`apps/web`） | PASS，exit 0 |
| `corepack pnpm@10 run build`（`apps/web`） | PASS，exit 0（Vite chunk-size warning 为既有） |
| `corepack pnpm@10 run lint`（`apps/web`） | PASS，exit 0 |
| shared AG1 契约（依赖，**切片时点**） | shared 43 files / 1363 tests；modeling 31 files / 1018 tests；freeze `sha256:5d96a8ce…`（2026-12-07 DOCS-CLEAN3 当前最终：shared 47/1620、modeling 34/1236、freeze `35b19c43…`） |

### 14.3 未运行 / 未证明

- **INT 时点 E-01..E-07 真栈 e2e 全部 not-run。** N9C（同日）已在隔离栈上对最终版
  spec 运行 on/off/invalid 三模式，逐项结果见 §14.5；E-04/E-06/E-07 仍为部分覆盖，
  E-01/E-02/E-03/E-05 为隔离栈 PASS，但不构成生产/发布证据。
- 性能预算（selection mapping、pick/hover、首屏）未测/未定；OQ-01..OQ-14 仍
  开放。
- 两套 selection adapter 的收敛（OQ-13）、`documentToken`/`listTabs` 服务端实现
  （OQ-01/OQ-02）未做。
- 未部署、未发布、未改 contract bundle/freeze；G0 NO-GO、G1 formal 0/15、Stage 1
  未启动不变。

### 14.4 不宣称

- 不宣称本切片已通过真栈、已可产品化、已替换 Part Studio 选择/store/undo 权威。
- 不宣称 gated Assembly tab 是 Assembly 功能；它仍是 not-implemented 占位。
- 不宣称 shared 契约已被本切片冻结或 bump；shared AG1 变更是独立契约工作。
- 不宣称 S-11、X-07、Gate、Phase B、发布或任何许可状态发生变化。

### 14.5 N9C 真栈 e2e 实际结果（隔离栈，2026-12-06）

> 本节记录最终版 spec 在隔离栈的三模式实测结果。**E-01/E-02/E-03/E-05 为 PASS；
> E-04/E-06/E-07 为 PARTIAL（明确部分覆盖）；不存在“E-01..E-07 全过”的结论。**
> 隔离栈使用 N9B bench Hub 镜像（`bench-ba98c27`）、独立端口/卷、source MS +
> 新 native addon（PSBRep 运行时握手 2/38）；live 9 容器未触碰，结束后
> `down -v`。证据只含脱敏 JSON/日志。

**运行命令（checked-in runner）：**

```powershell
$env:E2E_HUB_URL          = 'http://127.0.0.1:15400'
$env:E2E_MS_URL           = 'http://127.0.0.1:15401'
$env:E2E_WA_URL           = 'http://127.0.0.1:15402'
$env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:11500'
powershell -NoProfile -File scripts/e2e-workspace-runtime.ps1
```

runner 使用 `luban-cad/apps/web/playwright.workspace-runtime.config.ts` +
`vite.workspace-runtime.config.ts`，每个模式在 `:15300` 独立启动带显式
`VITE_*` 的 Vite，`reuseExistingServer=false`；默认 `test:e2e` 的 spec 缺省
`WORKSPACE_RUNTIME_MODE=off`，不会把 on 用例跑在 off server 上。

| ID | 模式 | 最终版结果 | 实际覆盖 / 限制 |
|---|---|---|---|
| E-01 | off | **PASS** | 旧 Part Studio `?model=` 路径打开；heavy runtime 模块 0；typed endpoint/frame 0；记录了 4 条基线 app 请求与 `/ipc` 基线；允许并实际观察到 3 个轻量模块 `preview-route/flags/diagnostics`；flags-off 打开沙箱路由 404 且不新增 app 请求。**不声称零 RPC/IPC/WS。** |
| E-02 | on | **PASS** | gated Assembly 文案可见；无 Part Studio host/打开视口；零 Hub/MS app 请求、零 `/ipc`/`/ws`。 |
| E-03 | on | **PASS** | 两个 fixture host 的 domainKey/store 隔离；dispose 后 activate 返回 `workspace/session-disposed`；另一 host 仍 active；零 app 请求/WS。浏览器模块探针（非 jsdom）。 |
| E-04 | on | **PARTIAL** | UI：fixture resolved + `persistable=false` + `selection/version-unpinned`；补充无 resolved 探针：`display-only` + `selection/legacy-unresolved`，refs=0；kind/identity 不匹配 -> `rejected` + `selection/identity-kind-mismatch`，refs=0。**无 MS/BIS 持久化 oracle**，零 app 请求只是必要条件。 |
| E-05 | on | **PASS** | registry 只解析：extrude gated/featureOp、thicken gated/readOnly、未知 unsupported；零派发、零 app 请求/WS。浏览器模块探针。 |
| E-06 | invalid | **PARTIAL** | 任意非法字符串 -> `flags/invalid-value`（2 个），enforce -> `flags/enforce-unavailable`（2 个），全部保守回退且路由不存在；可执行注入：缺 documentToken（host + tab directory）、未注册 kind、assembly gated、重复 order、inactive/disposed host 全部按稳定诊断拒绝且 refs=0。**NOT COVERED**：真正并发的 activate/dispose 交错（单线程无法在不改产品代码时强制）；invalid 模式下生产路由不存在，unknown-kind 只能探针覆盖。 |
| E-07 | on/off | **PARTIAL** | flags-off 路由缺失且回滚到旧路径；preview 交互零 app 请求/WS、零 typed frames。**无持久化 oracle**（无 MS/briefcase/BIS 快照），不能据此证明零 BIS/params 写入。 |

**同轮 N3B 补充（PUBLIC-BLOCKED-CAPABILITY-GATE §3.2）：** 面删除
`blocked-kernel` 菜单禁用、无 HITL/删除 toast、选择保持；Thicken 走能力引导
对话框；零写 IPC 帧、特征树不变；工具注册表中 delete-face/Thicken 入口不存在，
而 `OffsetFaces` 与 edge-only `DeleteSubEntities` 合法保留（不声称“所有工具
不可达”）。**PASS**。

**仍 NOT COVERED：** 真实 MS-resolved selection identity 下的 E-04 持久化路径、
BIS/params 持久化 oracle、生产装配/多用户/HA/DR、发布产物/native CI、D-I 性能
预算。证据：`docs/architecture/N9C-E2E-EVIDENCE-2026-12-06/`
（`on.json/on.log`、`off.json/off.log`、`invalid.json/invalid.log`、
`n3b-on.json/n3b-on.log`，均已脱敏）。
