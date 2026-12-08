# Typed Workspace 与 Selection 契约（2026-12-06，Proposed）

> 状态：**Proposed 设计建议；不是 ADR 批准、不是实现授权、不是 Gate/发布证据。**
> 日期：2026-12-06
> 关联：`ADR-G2-03-typed-workspace-tabs.md`（Proposed）、ADR-MAP-03/06/07/09、
> `ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md` P1-13/P1-14、
> `CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md` §5.1、
> `PUBLIC-REPO-TARGET-LAYOUT-2026-12-06.md` §3、`SHARED-RUNTIME-BOUNDARY-2026-12-06.md`。
> 影响面：web 路由/页签/store/对话框、viewer 选择适配、shared workspace/selection 契约、
> 私有 MS 的 tab 发现/版本引用、未来 Assembly/Drawing 的注册接缝。
> 本文件只使用公开/脱敏事实；不包含私有路径、私有源码、密钥或 native 构建证据。

---

## 0. 一句话

**把“文档 / 工作区 / 页签 / 版本 / 选择”拆成可类型化、可失败关闭的契约：**
`DocumentRef`、`WorkspaceRef{kind,versionRef?}`、`LubanTab`/`TabDirectory`/
`WorkspaceModule`、`SelectionRef{document,workspace,occurrencePath[],bodyKey,
topologyRef,vertexRef}`、`SelectionDomain`、per-session store/`ViewportHost`、
`CommandRegistry`。旧 `WorkspaceRef` 与 `CanvasSelection` 只做**读兼容**；首个验收是
“加入一个 gated Assembly stub tab，不改 Part Studio 模块、不产生可写工作区”，**不实现
完整 Assembly/Drawing**。

---

## 1. 背景与当前事实

> 术语：MS = 私有 Modeling Server；PS = Part Studio；`CanvasSelection` 指 web 当前
> 画布选择 DTO；`SelectionRef`/`SelectionDomain` 是本文件建议的新契约（未实现、未接线）。

### 1.1 当前存在三个同名 `WorkspaceRef`，语义不同

| 位置 | 形状 | 用途 | 问题 |
|---|---|---|---|
| `luban-cad/apps/web/src/common/workspace/workspace-ref.ts` | `{ iTwinId, iModelId, modelId? }` | URL 路由/`?model=` | 只有定位符，无 kind/tab/version；`modelId` 被当 Part Studio scope |
| `ADR-G2-03`（Proposed） | `{ iTwinId, iModelId, modelId?, kind, tabId, versionRef? }` | 目标 typed tab 定位 | 仍是 locator 复合体；未实现 |
| `packages/shared/src/modeling/identity.ts` | `{ workspaceId, workspaceKind?, ledgerId? }` + `DocumentRef{documentToken,iModelId?}` + `PinnedVersionRef` | 持久引用 scope | 与 web/ADR 字段不一致；`workspaceKind` 可选，无 imported/derived |

同一名字同时表示“路由定位符”“页签定位符”“持久身份 scope”，是后续串扰与错误写入的
根源之一。

### 1.2 页签仍是 Part Studio 专用

- `PartStudioInfo { id,name,order,defModelId,physModelId }`（`packages/shared/src/rpc/
  LubanFeatureRpcInterface.ts`）只有 Part Studio 字段；
- `listPartStudios` 是当前读面；`PartStudioTabs`、路由、树、底部 Dock 都围绕 Part Studio；
- 发现依赖 `UserLabel` 前缀 `LubanFeaturePartition:<id>`；新 tab 类型只能再发明前缀，
  `listPartStudios`/文档模式探测看不见；
- `docs/architecture` 中 `LubanTab`/`TabDirectory`/`WorkspaceModule` 目前**不存在**。

### 1.3 选择仍是 `bodyKey + topologyId` 的 legacy 形态

- `apps/web/src/modules/part-studio/types.ts` 的 `CanvasSelection`：
  `kind/id/label/ownerBodyKey?/topologyId?/cacheId?/sketchId?/entityId?/...`；
- `ownerBodyKey` 注释明确是 BIS body element id（ECInstanceId 口径）；
  `topologyId` 是 legacy 内核 `{nodeId,entityId}`；`cacheId` 是会话缓存；
- `packages/viewer/src/selection/modeling-selection-adapter.ts` 已有
  `CanvasSelection + resolved identity -> PersistentRef` 的适配与 35 个定向测试，
  但**未接生产**；没有 occurrence path，没有 typed selection store；
- `connection.selectionSet` 只做 body 级单向投影（`internal/selection-authority.ts`），
  这个正确边界应保留。

### 1.4 会话态是全局单例、单页面、单连接

- `apps/web/src/modules/part-studio/stores/use-part-studio-store.ts` 是模块级
  `create(...)` 单例；`PartStudioPage` 单页面/单连接；多 Part Studio 切换时
  feature 树/body 缓存/对话框可能串扰；
- 对话框在提交时才读 `useWorkspaceRef()?.modelId`，切换 scope 后可能写到新 scope；
- 相机/undo 是文档级共享；没有 per-session host；
- 没有 `WorkspaceModule`，加 Assembly/Drawing 必须改 Part Studio 路由/store/页签/选择。

### 1.5 已批准/已提出的正确方向

- ADR-G2-03 的 typed tab、legacy 双读、旧 URL 默认、`WorkspaceModule` stub 方向正确；
- ADR-MAP-03 的 ID-first + `RefScope`、ADR-MAP-06 的 `QuerySpec`/`SelectionSpec`
  是选择持久化的唯一方向；
- ADR-MAP-07 的 interface registry 是 feature 接口来源，不应被 UI 再手写一份；
- ADR-MAP-09 的 command envelope/组/undo 边界是命令注册与 session ownership 的基础；
- 上述均为契约草案或 Proposed，**没有任何一项是已实现事实**。

---

## 2. 目标

1. **身份分层**：区分 `DocumentLocator`（路由）、`DocumentRef`（身份）、`WorkspaceRef`
   （工作区身份）、`WorkspaceRoute`（UI 定位），禁止再用一个对象承担三种语义。
2. **typed tab**：`LubanTab`/`TabDirectory`/`WorkspaceKind` 提供统一发现；旧文档零迁移，
   `listPartStudios` 保留为过滤视图；新 tab 类型写显式记录，不用 `UserLabel` 作为新身份。
3. **WorkspaceModule**：Part Studio 是第一个实现；Assembly/Drawing 只注册 gated stub，
   不实现功能、不创建可写空工作区。
4. **SelectionRef/SelectionDomain**：选择引用包含 document/workspace/occurrencePath/
   bodyKey/topologyRef/vertexRef；与 `CanvasSelection` 单向适配；解析失败 fail-closed，
   无 nearest/area/index/head fallback。
5. **per-session store/ViewportHost**：每个 document+workspace+session 一个 host；
   树/body/选择/对话框/相机/undo 不跨 tab 串扰；`connection.selectionSet` 仍是单向投影。
6. **CommandRegistry**：命令入口的单一注册面；映射到既有 `toolId`/对话框/FeatureOp/
   EditTools；AI agent 复用同一 ID；不新建第二套建模 API。
7. **可迁移/可回滚**：全部新契约先 additive/shadow，再 enforce；旧 URL、旧文档、
   `listPartStudios`、`CanvasSelection` 读路径保留；失败可回退。
8. **首个 stub 验收**：证明“加一个 gated tab 不改 Part Studio”即可，不铺 Assembly/
   Drawing 功能。

---

## 3. 非目标

- 不实现 Assembly/Drawing/Variable Studio/Imported/Derived 的产品功能、求解器、HLR、
  BOM、PMI、工程图页面；
- 不实现版本 restore/compare/fork；只在 G1 只读版本语义可用时接 `versionRef`；
- 不实现多文档分屏、多视口、多用户 presence/comments；
- 不实现 WorkspaceModule 的完整插件加载/热插拔；
- 不把 tab 元数据迁入新 schema 后删除旧 `UserLabel`；
- 不修改 RPC/IPC/FeatureOp 签名；不新增建模 API；
- 不修改已批准 ADR；本文件只提出契约与迁移建议；
- 不在本文件写产品代码、不改 `CLAUDE.md`、不 commit。

---

## 4. 备选方案

| 方案 | 内容 | 结论 |
|---|---|---|
| A | 继续用 `UserLabel` 前缀作为唯一发现机制 | **拒绝**：每个新 tab 类型发明前缀；`listPartStudios`/文档模式/首页看不见；隐式契约不可版本化 |
| B | 一个 Part Studio 一个 iModel | **拒绝**：违反文档级 changeset/权限/版本；跨工作区引用不可表达 |
| C | 只在 URL 加 `kind`，不改数据/tab 记录 | **拒绝**：刷新/冷开/列表无法发现；只是 UI 壳 |
| D | 立即实现 Assembly/Drawing + 完整 WorkspaceModule | **拒绝（本阶段）**：范围过大；G1 未通过；先冻结 tab 身份与选择契约 |
| E | 把 tab 元数据塞进 Part Studio `JsonProperties` | **拒绝**：Part Studio 成为所有 tab 的元数据垃圾桶；schema 耦合 |
| F | 要求旧文档全量迁移到显式 tab 记录 | **拒绝（本阶段）**：旧库风险/成本高；先双读合成 |
| G | 保留全局 store，只加 `SelectionRef` 适配 | **拒绝**：选择/树/对话框/undo 仍会跨 tab 串扰；无法证明 per-session 隔离 |
| H | 分层身份 + typed tab 双读 + WorkspaceModule stub + per-session host + SelectionRef + CommandRegistry | **推荐**：旧文档零迁移，加工作区不改 Part Studio，选择失败关闭，可渐进 enforce |

**推荐 H。** 它把 ADR-G2-03 的 tab 方向、ADR-MAP-03/06 的 ID-first 选择、ADR-MAP-09 的
session/undo 边界组合成可执行的迁移路线；不要求一次性实现 Assembly/Drawing。

---

## 5. 推荐契约（草案）

### 5.1 身份分层

```ts
/** 路由定位符：只用于 API/URL，不是身份。 */
interface DocumentLocator {
  readonly iTwinId: string;
  readonly iModelId: string;
}

/** 文档身份：documentToken 是身份根；iTwinId/iModelId 只是定位符。 */
interface DocumentRef {
  readonly documentToken: DocumentToken;
  readonly iTwinId?: string;   // 项目定位符，非身份
  readonly iModelId?: string;  // 存储定位符，非身份
}

type WorkspaceKind =
  | "partStudio"
  | "assembly"
  | "drawing"
  | "variableStudio"
  | "imported"
  | "derived";

/** 工作区身份：kind 是新写必需；versionRef 是 scope pin，不是身份。 */
interface WorkspaceRef {
  readonly workspaceId: StableId;
  readonly kind: WorkspaceKind;
  readonly versionRef?: VersionRef;  // 可选 pin；缺省=会话内继承，不得 head fallback
  readonly ledgerId?: string;        // BIS/存储定位符，非身份
}

type VersionRef = PinnedVersionRef; // changesetId/namedVersionId/changesetIndex；无 head/latest

/** UI 路由：旧字段在此层兼容，不进入身份层。 */
interface WorkspaceRoute {
  readonly locator: DocumentLocator;
  readonly modelId?: string;     // legacy Part Studio scope
  readonly tabId?: string;       // typed tab
  readonly kind?: WorkspaceKind; // 缺省 partStudio（仅读兼容）
  readonly version?: string;     // 必须解析为 VersionRef，否则失败
}
```

规则：

1. **身份 vs 定位符**：`documentToken`/`workspaceId`/persistent refs 是身份；
   `iTwinId`/`iModelId`/`modelId`/`ledgerId`/`defModelId`/`physModelId` 只是存储/路由
   定位符，不得作为持久身份或 QuerySpec 输入。
2. **禁止客户端 mint token**：web/viewer 不得从 `iModelId` 派生 `documentToken`；
   `documentToken` 必须由服务端文档打开/列表响应提供。未拿到 token 时，选择/ tabs
   只能做会话内 UI，不能持久化为 `SelectionRef`/`PersistentRef`。
3. **旧 web `WorkspaceRef` 在路由层保留旧字段**：新增 `WorkspaceRoute`/
   `toDocumentLocator`/`toWorkspaceRoute` 适配；`parseWorkspaceRef` 可继续返回旧形状，
   避免破坏旧调用点；不要求旧 URL 迁移。新代码只使用 `WorkspaceRoute`，旧字段不再进入
   身份层。
4. **ADR-G2-03 的 `WorkspaceRef` 被拆分**：其 `iTwinId/iModelId/modelId` 归
   `DocumentLocator`，`tabId` 归 `LubanTab`，`kind` 归 `WorkspaceRef`，`versionRef` 归
   `VersionRef`；不再保留一个混合 locator 的 `WorkspaceRef` 名字。
5. **shared `WorkspaceRef` 版本化演进（非纯 additive）**：保留 `workspaceId`；canonical
   类型要求 `kind`；旧形状以 `LegacyWorkspaceRef{workspaceKind?}` 保留读兼容，由 adapter
   映射为 `kind` 并产生 `workspace/legacy-kind-defaulted` 诊断；该默认值不得写回、不得
   作为新 tab 的身份。`workspaceKind` 在下一版本标记 deprecated；`imported|derived` 为
   union 扩展。此变更需要 shared 版本 bump 与双端同发布，不得用旧产物冒充新契约。
6. **tab 身份 vs workspace 身份**：`(documentRef, tabId)` 是 tab 身份；
   `(documentRef, workspaceId)` 是工作区身份。Part Studio 首版可令 `workspaceId == tabId`，
   但必须在 tab 记录中显式映射；不得假设、不得用 `modelId`/`UserLabel`/数组下标记身份。
7. **版本 pin**：`VersionRef` 只能指向可解析的 changeset；必须至少含 `changesetId`
   或可解析到 changeset 的 `namedVersionId`/`changesetIndex`，空对象/不可解析一律
   fail-closed。NamedVersion 只做展示/索引，必须解析到 changeset；未 ready 返回结构化
   错误，不返回假快照。若 `WorkspaceRef.versionRef` 与 `RefScope.versionRef` 同时存在
   且不一致，失败关闭（`workspace/version-scope-mismatch`）。

### 5.2 `LubanTab` 与 `TabDirectory`

```ts
interface LubanTab {
  readonly tabId: string;                 // 稳定 id；服务端分配/合成
  readonly tabType: WorkspaceKind;        // 目标 typed tab 类型
  readonly name: string;
  readonly order: number;                 // 文档内显示序；不是身份
  readonly workspaceRef: WorkspaceRef;    // tab -> 工作区身份映射
  readonly modelSet: {
    readonly defModelId?: string;         // 仅 Part Studio 等
    readonly physModelId?: string;
    readonly drawingModelId?: string;
    readonly sheetModelId?: string;
  };
  readonly sourceRef?: {                  // imported/derived
    readonly documentRef: DocumentRef;
    readonly workspaceRef?: WorkspaceRef;
    readonly versionRef?: VersionRef;
    readonly tabId?: string;
  };
  readonly capabilities: {
    readonly canOpen: boolean;
    readonly canWrite: boolean;
    readonly commandIds?: readonly string[];
    readonly reason?: string;             // gated/not-implemented/damaged
  };
  readonly health: {
    readonly state: "ok" | "damaged";
    readonly reasons: readonly string[];
  };
  readonly metadata?: Readonly<Record<string, unknown>>; // 非身份扩展
}

interface TabDirectory {
  listTabs(document: DocumentRef | DocumentLocator): Promise<ListTabsResult>;
  getTab(document: DocumentRef | DocumentLocator, tabId: string): Promise<LubanTab | null>;
  resolveWorkspace(
    document: DocumentRef | DocumentLocator,
    tabId: string,
  ): Promise<WorkspaceResolution>;
}

interface ListTabsResult {
  readonly tabs: readonly LubanTab[];
  readonly diagnostics: readonly WorkspaceDiagnostic[];
}

interface WorkspaceDiagnostic {
  readonly code: string;                 // 稳定错误码
  readonly message: string;
  readonly tabId?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

type WorkspaceResolution =
  | { readonly status: "resolved"; readonly tab: LubanTab;
      readonly workspace: WorkspaceRef }
  | { readonly status: "not-found" | "damaged" | "gated" | "unsupported";
      readonly diagnostics: readonly WorkspaceDiagnostic[] };
```

规则：

1. **`listTabs` 是新增读面**；`listPartStudios` 保留为 `tabType=partStudio` 的过滤视图，
   字段/顺序/降级行为与旧读面一致；双读窗口内两者必须一致。
2. **legacy 合成在服务端**：旧文档没有显式 tab 记录时，由私有 MS 从
   `LubanFeaturePartition:<id>` + def/phys model 合成 `partStudio` 条目；web 不得解析
   `UserLabel` 前缀，也不得自行猜类型。缺 phys model 的条目 `health=damaged`，
   可见但 `canOpen=false`，不得当可写 scope。
3. **新 tab 记录**：只有显式 BIS tab 记录/aspect 与功能实现后才写；不得写进 Part Studio
   `JsonProperties`；不得要求旧文档迁移；旧前缀只读不删除。
4. **gated tab**：`capabilities.canOpen=false` 或 `canWrite=false` 的 tab 可以出现在
   `listTabs` 中，但打开只显示 gated/not-implemented；不得创建空可写工作区。
5. **缓存/失效**：`TabDirectory` 是文档级读模型；按 changeset/tab 变更失效；不得成为
   全局单例、不得跨文档复用。
6. **权限/版本**：ACL 至少到 document/tab；打开前检查；`versionRef` 未 ready 时
   `canOpen=false` 或返回只读/结构化错误，不返回假快照。
7. **一致性不变量**：`tab.tabType === tab.workspaceRef.kind`；不一致 →
   `workspace/tab-workspace-kind-mismatch`，标记 damaged 且拒绝打开，不得按其中一个字段
   猜测另一个。

### 5.3 `WorkspaceModule`

```ts
interface WorkspaceModule {
  readonly kind: WorkspaceKind;
  readonly capabilities: {
    readonly canCreate: boolean;
    readonly canOpen: boolean;
    readonly canWrite: boolean;
    readonly requiredCommands?: readonly string[];
    readonly reason?: string;             // 未实现/许可/依赖缺失
  };
  readonly selectionSchema: SelectionSchema;  // 允许的 SelectionRef kinds/filters
  readonly undoPolicy: "session" | "none";
  createSession(ctx: WorkspaceSessionContext): Promise<WorkspaceSessionHost>;
  contributeCommands?(registry: CommandRegistry): void;
}

interface WorkspaceSessionContext {
  readonly document: DocumentRef;
  readonly workspace: WorkspaceRef;
  readonly versionRef?: VersionRef;
  readonly sessionId: string;
  readonly actor?: ActorRef;
}

interface SelectionSchema {
  readonly kinds: readonly SelectionKind[];
  readonly filters?: readonly SelectionSpec["filters"]; // ADR-MAP-06
  readonly ordered?: boolean;
}
```

规则：

1. Part Studio 是第一个实现；Assembly/Drawing 只注册 gated stub：
   `capabilities.canOpen=false`、`createSession` 返回 gated host（无 BriefcaseConnection、
   无命令、无写）或直接返回 `workspace/not-implemented`。
2. 加一个 stub tab **不得修改 Part Studio 模块**：Part Studio 的 store/tree/dialog/
   selection/undo 不因新 `WorkspaceKind` 出现而改分支；新模块通过注册表挂入。
3. `WorkspaceModule` 不实现功能生命周期/插件热加载；首版只要求“创建/打开/关闭 host”的
   最小契约。
4. 模块能力必须诚实：`canOpen=false` 不得被 UI 解释为“可打开的空工作区”；`canWrite`
   必须由后端/租约/ACL 最终校验，不能只信前端。

### 5.4 `SelectionRef` 与 `SelectionDomain`

```ts
/** 新契约的 body 身份：NamingService 分配的 opaque id，不是 ECInstanceId。 */
type BodyKey = BodyId;

type SelectionKind =
  | "body" | "face" | "edge" | "vertex"
  | "part" | "feature"
  | "sketchEntity" | "sketchVertex"
  | "region" | "mateConnector";

type TopologyRef =
  | { readonly kind: "body"; readonly bodyId: BodyId }
  | { readonly kind: "face"; readonly faceId: FaceId }
  | { readonly kind: "edge"; readonly edgeId: EdgeId }
  | { readonly kind: "plane"; readonly planeId: PlaneId }
  | { readonly kind: "curve"; readonly curveId: CurveId }
  | { readonly kind: "surface"; readonly surfaceId: SurfaceId };

interface VertexRef {
  readonly kind: "vertex";
  readonly vertexId: VertexId;
  readonly role?: SketchVertexRole;       // 草图顶点绑定角色
  readonly edgeId?: EdgeId;               // 拓扑顶点可选宿主边
}

interface OccurrencePathStep {
  readonly occurrenceId: StableId;        // assembly occurrence 持久 id
  readonly transformRevision?: string;    // 可选 pin；不是显示索引
}

interface SelectionRef {
  readonly kind: SelectionKind;
  readonly document: DocumentRef;
  readonly workspace: WorkspaceRef;
  readonly occurrencePath: readonly OccurrencePathStep[]; // Part Studio = []
  readonly bodyKey?: BodyKey;             // body/face/edge/vertex 必需
  readonly topologyRef?: TopologyRef;     // face/edge/body/plane/curve/surface
  readonly vertexRef?: VertexRef;         // vertex 必需
  readonly partId?: PartId;
  readonly featureId?: FeatureInstanceId;
  readonly portId?: string;               // feature 端口；可选
  readonly sketchRef?: {
    readonly sketchId: SketchId;
    readonly entityId?: SketchEntityId;
    readonly vertexId?: SketchVertexId;
    readonly role?: SketchVertexRole;
  };
  readonly regionRef?: RegionRef;
  readonly mateConnectorId?: MateConnectorId;
  readonly configContext?: ConfigContext;
}

interface SelectionDomain {
  readonly document: DocumentRef;
  readonly workspace: WorkspaceRef;
  readonly occurrencePath: readonly OccurrencePathStep[];
  readonly mode: "model" | "sketchEdit" | "drawingSheet";
  readonly sessionId: string;
  readonly configContext?: ConfigContext;
  readonly domainKey: string;             // 上述字段的 canonical hash
}
```

**必填矩阵**

| kind | 必需字段 |
|---|---|
| `body` | `bodyKey`（或 `topologyRef.kind="body"`，二选一且一致） |
| `part` | `partId` |
| `face` / `edge` | `bodyKey` + `topologyRef`（kind 匹配） |
| `vertex` | `bodyKey` + `vertexRef` |
| `feature` | `featureId`（可在 Part Studio 根 occurrencePath） |
| `sketchEntity` / `sketchVertex` | `sketchRef`（entity/vertex 按 kind） |
| `region` | `regionRef` |
| `mateConnector` | `mateConnectorId` |

**规则**

1. **`bodyKey` 是 opaque 身份**：新契约的 `BodyKey` 必须由 MS NamingService 分配；
   旧 `CanvasSelection.ownerBodyKey`（ECInstanceId 口径）只能作为 adapter 输入，
   不得直接填入 `SelectionRef`。无 resolved 身份时，选择只能显示，不能持久化/写。
2. **`occurrencePath` 是稳定路径**：Part Studio 为 `[]`；Assembly 用 occurrence 持久 id
   的从根到叶路径；不得用显示行号、数组下标、变换序号或名称。首版不实现 Assembly，
   但类型与失败关闭逻辑先冻结。
3. **`topologyRef`/`vertexRef` 不重复 scope**：scope 由 `SelectionRef.document/workspace/
   occurrencePath` 提供；转成 shared `PersistentRef` 时再补 `RefScope`。
4. **`SelectionDomain` 是活动上下文**：per-session host 持有；选择 store 按 `domainKey`
   分区；命令在打开时捕获 domain，提交时重新校验；不一致 → `command/domain-stale`，
   零写。
5. **持久化规则**：`SelectionRef -> PersistentRef` 需要 `document.documentToken` 与
   `workspace.versionRef`（或等价的 pinned `RefScope.versionRef`）；缺任一 →
   `selection/version-unpinned`，只能会话使用，不得写入 params。
6. **解析规则**：`PersistentRef -> SelectionRef` 必须 scope/document/workspace/
   occurrencePath 匹配活动 domain；否则 `selection/domain-mismatch`；不得 head/default
   fallback，不得 nearest/area/index/centroid 重绑。
7. **selection kind 与 QuerySpec**：交互选择归一为 ADR-MAP-06 的 `literal` QuerySpec
   （或显式传播规则）；前端不得自行传播后伪装成设计意图；`SelectionRef` 是 UI/host 的
   稳定引用，`QuerySpec` 是持久设计意图，两者通过 adapter 转换，不互相替代。
8. **配对不变量**：`SelectionRef.document` 与 `SelectionRef.workspace` 必须来自同一
   `TabDirectory.resolveWorkspace` 结果；不得把 A 文档的 `workspaceId` 拼到 B 文档的
   `documentToken`，也不得把 occurrencePath 挂到不属于它的 workspace。交叉拼接一律
   `selection/domain-mismatch`。

**旧 `CanvasSelection` 兼容**

| 旧字段 | 处理 |
|---|---|
| `kind` | 映射到 `SelectionKind`；未知 kind → `selection/unsupported-selection-kind` |
| `id` | 仅显示/路由；不得当持久 id |
| `ownerBodyKey` | legacy BIS element id；必须经 MS 解析为 `BodyKey` 才能进入 `SelectionRef` |
| `topologyId` | legacy `{nodeId,entityId}`；必须经 MS 解析为持久 face/edge id |
| `cacheId` | 会话缓存；不进入 `SelectionRef`，不得持久化 |
| `sketchId/entityId/constraintId` | 旧局部 id；必须经 MS 解析为 `SketchId/SketchEntityId/...` |
| `label/featureType` | 显示/路由元数据；不是身份 |

`viewer` 的 `modeling-selection-adapter.ts` 保留并接生产：`CanvasSelection + resolved
identity -> PersistentRef`。未提供 resolved identity 时返回诊断，选择保持 display-only；
不得回退到 `ownerBodyKey`/`topologyId`/`cacheId`。`connection.selectionSet` 仍只做
body 级单向投影，子实体永不写入。

### 5.5 per-session store 与 `ViewportHost`

```ts
interface WorkspaceSessionHost {
  readonly domain: SelectionDomain;
  readonly store: WorkspaceSessionStore;     // 每 host 独立
  readonly viewport: ViewportHost;
  readonly commands: CommandRegistry;
  readonly undo: SessionUndo;
  mount(container: HTMLElement): Promise<void>;
  activate(): void;
  deactivate(): void;                        // 停用但可保留/销毁，由策略决定
  dispose(): Promise<void>;
}

interface ViewportHost {
  readonly domain: SelectionDomain;
  readonly connection?: BriefcaseConnection; // gated/只读时可无
  attach(container: HTMLElement): Promise<void>;
  detach(): void;
  projectSelectionToSelectionSet(): void;    // 仅 body 级单向投影
  dispose(): Promise<void>;
}

interface WorkspaceSessionStore {
  readonly domainKey: string;
  dispose(): void;
}

interface SessionUndo {
  canUndo(): boolean;
  canRedo(): boolean;
  undo(): Promise<void>;
  redo(): Promise<void>;
}
```

规则：

1. **一个 host 对应 `(documentToken, workspaceId, sessionId, viewportId?)`**；不得再用
   模块级 zustand 单例承载所有文档/tab。`usePartStudioStore` 在迁移期变为
   “当前 active Part Studio host 的兼容 facade”，最终由 `useWorkspaceSession()` 取代。
2. **状态键含 domain**：feature 树/body 缓存/选择/对话框/sketch/tool/相机/undo 的 key
   必须包含 `domainKey`；切 tab 时 `deactivate()`，旧树/旧 body 不得残留；失败时清空
   或显示明确错误，不得回退到旧 scope。
3. **对话框捕获 domain**：打开时记录 `SelectionDomain`；提交前校验仍是同一 host/
   workspace/version；不一致 → `command/domain-stale`，零写；切 tab 时关闭或重挂。
4. **相机/undo**：首个实现采用 per-host 隔离（相机、undo 栈都不跨 tab 静默共享）；
   文档级共享是产品决策，需另行证据/ADR，本文件不裁决最终语义，但不允许“静默作用到
   错误 tab”。`BriefcaseTxns` 随 connection；push/autosave 清 native undo 的边界
   按 ADR-MAP-09，不伪造跨 push undo。
5. **ViewportHost 只做视图**：连接、viewport、selectionSet 投影、装饰件；不持有 feature
   树/对话框/命令/undo 业务状态。装饰件仍是显示投影，不参与拾取/持久化。
6. **多 tab 策略**：首版允许“一个 active host + 其他 host park/销毁”；不得同时持有多个
   可写 briefcase 连接；多视口/多文档分屏不在本阶段。

### 5.6 `CommandRegistry`

```ts
interface CommandDefinition {
  readonly commandId: string;             // 稳定；UI/快捷键/AI 共用
  readonly toolId?: string;               // 既有 iTwin/editor toolId
  readonly dialogId?: string;
  readonly workspaceKinds: readonly WorkspaceKind[];
  readonly selection: SelectionSpec;      // ADR-MAP-06
  readonly writePath: "featureOp" | "editTools" | "sketchEdit" | "readOnly";
  readonly undoPolicy: "group" | "none";
  readonly capabilities?: readonly string[];
  readonly agent?: {
    readonly callable: boolean;
    readonly hitl: "none" | "preview-confirm";
  };
}

interface CommandRegistry {
  register(def: CommandDefinition): void;
  resolve(commandId: string, domain: SelectionDomain): CommandResolution;
  list(domain: SelectionDomain): readonly CommandDefinition[];
}

type CommandResolution =
  | { readonly status: "available"; readonly definition: CommandDefinition }
  | { readonly status: "gated" | "unsupported";
      readonly code: string;
      readonly diagnostics: readonly WorkspaceDiagnostic[] };
```

规则：

1. **CommandRegistry 是入口注册面，不是建模 API**：`writePath` 只允许既有 P0-05 管道
   （FeatureOp / `EditTools.startCommand` + 标准 IPC / 草图编辑）；不得新增旁路。
2. **静态定义 + per-session 可用性**：定义是冻结契约；每个 host 根据 `WorkspaceModule.
   capabilities`、租约/ACL/版本计算 `available|gated|unsupported`；不可用返回稳定诊断，
   不隐藏为“假成功”。
3. **选择约束**：命令声明 `SelectionSpec`（filter/min/max/ordered/propagation）；提交前
   由 host/后端校验；不匹配 → `command/selection-invalid`。
4. **AI agent**：复用同一 `commandId`/`toolId`；`agent.callable` 与 `hitl` 是契约字段，
   破坏性操作继续 preview→confirm→commit；不得另起工具注册表。
5. **与 ADR-MAP-07 的关系**：`PartStudioInterfaceRegistry` 定义 feature 接口/参数/端口；
   `CommandRegistry` 只定义用户/AI 入口并引用 `interfaceId`/`toolId`，不复制参数 schema、
   不成为第二 feature registry。
6. **冻结**：`commandId` 与 `selection`/`writePath` 属于可冻结契约；新增 command 是
   additive，删除/改语义是 breaking，需版本 bump 与配对发布。

---

## 6. 数据流

### 6.1 打开/切换 tab

```text
URL / WorkspaceRoute
  -> DocumentLocator（iTwinId/iModelId + ?model/&tab/&kind/&version）
  -> 服务端文档打开/列表返回 DocumentRef(documentToken)
  -> TabDirectory.listTabs(document)
       legacy 合成（服务端）: partStudio tab
       显式记录: typed tabs / gated stubs
  -> 选择 LubanTab
  -> resolveWorkspace(document, tabId) -> WorkspaceRef{workspaceId,kind,versionRef?}
  -> WorkspaceModule.createSession(ctx)
  -> WorkspaceSessionHost{store, viewport, commands, undo}
  -> 设置 active SelectionDomain
```

切换时：`oldHost.deactivate()` → 新 host `activate()`；不得让旧 store/旧 body/旧对话框
参与新 domain 的写路径。

### 6.2 选择

```text
Viewport pick
  -> CanvasSelection（legacy 视图条目）
  -> adapter 需要 MS resolved identity
      有: SelectionRef(document/workspace/occurrencePath/bodyKey/topologyRef/vertexRef)
           -> per-host selection store（按 domainKey）
           -> body-level 投影到 connection.selectionSet（单向）
      无: display-only + diagnostic；不可被命令/FeatureOp 持久化
  -> 选择作为 command 输入时归一为 literal QuerySpec / 显式 SelectionSpec
```

### 6.3 命令/写入

```text
CommandRegistry.resolve(commandId, domain)
  -> 校验 selection/domain/version/租约/ACL
  -> writePath=featureOp: FeatureOp envelope（opId/baseRevision/groupId）
  -> writePath=editTools: EditTools.startCommand + 标准 IPC
  -> 标准事务/事件；一次 accept = 一个 operation group
  -> domain 在提交时重新校验；不一致零写
```

### 6.4 gated stub

```text
TabDirectory 返回 tabType=assembly, capabilities.canOpen=false
  -> 路由显示 gated/not-implemented
  -> 不创建 BriefcaseConnection/不创建可写 host/不注册写命令
  -> Part Studio 模块不受影响
```

---

## 7. 错误、兼容、迁移与回滚

### 7.1 稳定错误码（建议）

| 错误码 | 触发 | 行为 |
|---|---|---|
| `workspace/unsupported-kind` | 未知 `WorkspaceKind` | 列表可见/打开拒绝 |
| `workspace/tab-not-found` | tabId 不存在 | 404/结构化错误 |
| `workspace/tab-damaged` | 缺 def/phys model 等 | 可见但不可打开 |
| `workspace/tab-workspace-kind-mismatch` | `tabType` 与 `workspaceRef.kind` 不一致 | damaged；拒绝打开 |
| `workspace/document-token-missing` | 无 documentToken | 只允许会话 UI；禁止持久化 SelectionRef |
| `workspace/version-not-resolvable` | NamedVersion 无法解析到 changeset | 拒绝写/打开；不返回假快照 |
| `workspace/version-scope-mismatch` | WorkspaceRef 与 RefScope 版本 pin 不一致 | 拒绝 |
| `workspace/legacy-kind-defaulted` | 旧 `workspaceKind` 缺失，读时默认 partStudio | 诊断；不写回 |
| `workspace/not-implemented` | stub/unimplemented kind | gated；零连接/零写 |
| `selection/legacy-unresolved` | 旧 CanvasSelection 无 resolved 身份 | display-only；不可持久化 |
| `selection/unsupported-selection-kind` | 未知选择 kind | 拒绝 |
| `selection/identity-kind-mismatch` | kind 与 resolved 身份不一致 | 拒绝 |
| `selection/domain-mismatch` | SelectionRef/PersistentRef 不属于活动 domain | 拒绝 |
| `selection/version-unpinned` | 持久化缺 pinned version | 拒绝写 |
| `selection/ambiguous` | 解析多命中且非合法集合 | 拒绝；不取 first |
| `command/unavailable` | 当前 domain/capability 不可用 | 拒绝；不假成功 |
| `command/selection-invalid` | 选择不满足 SelectionSpec | 拒绝 |
| `command/domain-stale` | 提交时 domain/version 已变 | 零写 |
| `command/write-path-invalid` | 非 P0-05 写路径 | 拒绝 |
| `command/undo-unavailable` | 非本 session/不可逆/跨 push | 诚实返回空/错误 |

所有失败必须零写、结构化诊断、可归因；不得静默重试到另一个 tab/version。

### 7.2 兼容规则

1. **旧 URL**：缺 `kind` → `partStudio`；缺 `tabId` → `modelId` 或首个完整 scope；
   不 404、不强制重定向、不要求迁移。
2. **旧 web `WorkspaceRef`**：`parseWorkspaceRef`/`useWorkspaceRef` 保留旧 URL 解析
   能力与旧字段；新增 `WorkspaceRoute` 适配；旧调用点继续读 `modelId`，迁移期不改行为。
3. **旧 `listPartStudios`/`PartStudioInfo`**：保留；`listTabs` 是其超集/过滤视图；
   两者在双读窗口内必须一致；不得删除旧读面，直到所有客户端迁移且有证据。
4. **旧 `CanvasSelection`**：保留为 viewport pick 形态；adapter 单向转 `SelectionRef`；
   未解析的选择 display-only；不得把旧字段写入新 params/PersistentRef。
5. **旧 `UserLabel`**：继续只读；不删除；不作为新 tab 身份；不在 web 端解析前缀。
6. **shared `WorkspaceRef.workspaceKind`**：legacy 读兼容；新写只写 `kind`；版本 bump
   与双端同发布；不得在同一实例上同时写两个字段。
7. **版本引用**：`versionRef` 未 ready（G1 D5/D6/D7/D8 未闭环）时只读/为空；
   不把 NamedVersion 当可解析版本；未 ready 返回 409/结构化错误。

### 7.3 迁移阶段

| 阶段 | 动作 | 开关 | 证据 |
|---|---|---|---|
| M0 | inventory 三套 WorkspaceRef/CanvasSelection/store 调用点；建立旧 URL/旧文档 fixture；不改产品 | 无 | inventory + fixture hash |
| M1 | shared 新增/版本化契约：DocumentLocator/DocumentRef/WorkspaceKind/WorkspaceRef/SelectionRef/SelectionDomain（legacy adapter 保留）；viewer adapter 接开关（默认 legacy） | `SELECTION_REF_MODE=legacy` | 单测/适配测试；无行为变化 |
| M2 | 服务端 `listTabs` + legacy 合成；web `TabDirectory` 双读；`listPartStudios` 保留 | `TYPED_TABS_MODE=dual` | 旧/新列表一致性；零写 |
| M3 | `WorkspaceModule` + `WorkspaceSessionHost`；Part Studio 首个实现；`usePartStudioStore` 兼容 facade；状态键加 domain（shadow） | `SESSION_HOST_MODE=shadow` | 串扰诊断；旧路径零回归 |
| M4 | `SelectionRef` shadow：CanvasSelection → SelectionRef；resolved 才允许写；per-host selection store | `SELECTION_REF_MODE=shadow` | 映射诊断；写路径仍走旧 |
| M5 | `CommandRegistry` shadow：注册现有 ribbon/dialog/agent 命令；不改变派发 | `COMMAND_REGISTRY_MODE=shadow` | commandId/selection 映射报告 |
| M6 | 版本引用 off/readonly；stub tab gated；无空可写工作区 | `VERSION_REF_MODE=off/readonly` | 未 ready 错误；零假快照 |
| M7 | 逐项 enforce：TYPED_TABS/SESSION_HOST/SELECTION_REF/COMMAND_REGISTRY；旧兼容读保留 | 各 mode=enforce | 真栈 e2e；回滚演练 |

### 7.4 回滚

| 开关 | 关闭后行为 |
|---|---|
| `TYPED_TABS_MODE=off` | 回到 `listPartStudios` + `UserLabel` 发现；不删显式 tab 记录 |
| `SESSION_HOST_MODE=off` | 回到旧全局 store/单连接；不迁移数据 |
| `SELECTION_REF_MODE=legacy` | 只用 CanvasSelection；SelectionRef 只做诊断；不写新引用 |
| `COMMAND_REGISTRY_MODE=off` | 走旧 ribbon/dialog 入口；注册表只读/不派发 |
| `VERSION_REF_MODE=off` | 不写/不读 versionRef；旧只读路径不变 |

回滚不得：删除显式 tab 记录/旧标签；把只读版本变可写；把已写 SelectionRef 降级为
legacy 并回写；要求旧文档迁移；恢复第二套选择/undo 权威。

### 7.5 失败判据

- 旧文档漏列/顺序漂移/damaged 消失；`listTabs` 与 `listPartStudios` 不一致；
- 旧 URL 打开错误 scope 或要求迁移；缺 kind 被拒绝；
- 新 tab 类型需要改 Part Studio 内部/路由/选择/树；
- WorkspaceModule 只是名义；stub 创建了空可写工作区；
- 切 scope 后旧树/旧 body/对话框/相机/undo/选择串到新 scope；
- `versionRef` 写入但无法只读打开；NamedVersion 冒充版本键；未 ready 返回假快照；
- SelectionRef 无 resolved 身份仍可持久化；出现 nearest/area/index/head fallback；
- 命令绕过 FeatureOp/EditTools；或 CommandRegistry 成为第二建模 API；
- 以上任一失败：停功能，先修契约/宿主/兼容，不得以 UI 隐藏。

---

## 8. 首个 stub 验收

> 目标不是实现 Assembly/Drawing，而是证明“加工作区不改 Part Studio、选择/宿主/命令
> 边界可失败关闭”。以下全部 `not-run`。

| ID | 场景 | 通过判据 | 失败动作 |
|---|---|---|---|
| WS-1 | 旧 Part Studio 文档/旧 URL | `listTabs` 的 `partStudio` 条目与 `listPartStudios` 的 id/name/order/def/phys/damaged 一致；旧 URL 打开同一 scope；零数据写 | 修合成；不得改旧 URL |
| WS-2 | 加入 gated Assembly stub tab（测试 fixture） | `listTabs` 返回 stub；`canOpen=false`；打开显示 not-implemented；无 BriefcaseConnection/无写命令/零写；Part Studio 模块编译/测试不变 | 移除 stub；修模块边界 |
| WS-3 | 两个 Part Studio 切换 | 树/body/选择/对话框/相机/undo 不串；旧 host 停用后不能提交到新 host | 修 host/状态键 |
| WS-4 | 对话框 domain 捕获 | 在 A 打开、切到 B 提交 → `command/domain-stale`，零写；不写到 B | 修 domain 校验 |
| WS-5 | CanvasSelection 适配 | 有 resolved identity → SelectionRef 正确往返；无 → display-only + `selection/legacy-unresolved`；无 ownerBodyKey/topologyId fallback | 修 adapter；不得放行 |
| WS-6 | per-session store/undo | 两个 session 同用户不共享 undo/store；一个 session 不能撤另一个；push 清 native undo 诚实 | 修 session ownership |
| WS-7 | versionRef off/readonly | 不可解析版本返回结构化错误；不返回假快照；不写不可用版本 | 修版本门 |
| WS-8 | 真栈最小链路 | 真实栈打开/切换/拾取/一条只读或 gated 命令；不得 jsdom-only | 补真栈证据 |

补充要求：

- WS-2 的 stub 必须是**显式 typed tab 记录/测试 fixture**，不得靠 `UserLabel` 前缀；
- WS-3/WS-4 必须覆盖“旧树/旧 body 在新 scope 读失败时残留”的已知风险；
- WS-5 必须覆盖 face/edge/vertex/part/feature/sketchEntity/region 的 kind 匹配与失败负例；
- WS-7 必须明确 G1 D5/D6/D7/D8 未闭环时 `versionRef` 只能 off/readonly；
- 所有证据进入 `docs`/能力账本时标 `not-run` 或具体等级，不得把 stub 写成 Assembly 可用。

---

## 9. 不宣称

- 不宣称 `LubanTab`/`TabDirectory`/`listTabs`/`WorkspaceModule`/`WorkspaceSessionHost`/
  `SelectionRef`/`SelectionDomain`/`CommandRegistry` 已实现或已冻结；
- 不宣称 typed tab、per-session store、选择适配已接产品；`modeling-selection-adapter`
  仍只是测试覆盖，不是生产选择权威；
- 不宣称 Assembly/Drawing/Variable Studio/Imported/Derived 可用；stub 不是功能；
- 不宣称版本引用可用；G1 D5 仅部分证据，D3/D6/D7/D8 未闭环；
- 不宣称多 tab 相机/undo 最终语义已裁决；本文件只要求隔离与显式策略；
- 不宣称旧文档已迁移；旧 `UserLabel`/`listPartStudios` 仍保留；
- 不宣称 G0/G1/Stage 1 有任何变化，不宣称发布/多用户/HA/商业就绪；
- 不宣称本文替代 ADR-G2-03 的 ARB 签字或 ADR-MAP-03/06/07/09 的批准程序。

---

## 10. Owner 决策与开放问题

1. **`listTabs` 的所有者与时间**：由私有 MS 实现读面/legacy 合成，还是先由公共测试
   fixture 验证契约；需要跨仓计划。
2. **documentToken 发放**：现有 web 只有 iTwinId/iModelId；服务端在哪个打开/列表响应
   返回 documentToken；未返回前 SelectionRef 只能会话使用。
3. **`workspaceId` 与 `tabId` 关系**：Part Studio 是否允许 `workspaceId == tabId` 的
   简化；其他 kind 是否必须显式映射；需要契约冻结。
4. **版本引用就绪**：G1 D5/D6/D7/D8 的只读打开证据何时可用；`versionRef` enforce 的
   前置条件。
5. **相机/undo 最终粒度**：per-tab 还是 document 级；本文件首版采用 per-host 隔离，
   产品语义需 Owner 确认。
6. **WorkspaceModule 生命周期**：首版只做 create/open/close；插件加载/热插拔是否
   需要独立 ADR。
7. **CommandRegistry 冻结范围**：`commandId`/`selection`/`writePath` 是否进入
   contract bundle；与 ADR-MAP-07 interface registry 的边界。
8. **stub 范围**：Assembly/Drawing stub 是否允许出现在产品 UI（gated）还是仅测试
   fixture；未实现必须在 UI 明示。
9. **shared 版本**：`WorkspaceRef.kind` 必填、`imported/derived` 扩展、`workspaceKind`
   deprecated 需要 shared 版本 bump 与双端同发布；迁移窗口多长。
