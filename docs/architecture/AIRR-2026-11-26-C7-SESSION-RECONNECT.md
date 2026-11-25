# AIRR：G1 C7 — /ipc 会话重连（reconnect/reattach）首切片

- 标题：`SESSION_RECONNECT_MODE=off|shadow|enforce` 的 HttpOnly 重连 cookie、draining 会话窗口与同主体 reattach
- 日期：2026-11-26
- Owner：平台/会话隔离（G1 C7）
- 关联：`SESSION-ISOLATION-DESIGN.md` §3.1/§3.3/§4.5/§4.6/§6.6/§7.1/§8.4；`G1-EXECUTION-PLAN.md` C5/C7；`G1-WAVE2-STATUS-2026-11-23.md` §2 第 6 条（C7 未实现）；`EXCEPTIONS.md`（无新增例外）
- 预计影响仓：私有 `luban-backend/modeling-server` + 公共文档。`shared`/`web`/`viewer`/`editor`/`itwinjs-core`/`imodelhub-services`/`webhook-agent` **不改**
- 是否需要 ADR：**否**。不新增公共 RPC/shared 契约/schema/数据迁移/native/渲染/求解器接口；只新增 MS 内部配置、内存 token 表与一个 WS 握手 `Set-Cookie`

> 状态：**实现完成（默认 off）+ 单元/传输 canary；Proposed，ARB 签字未记录**。
> 私有 MS 本地提交 `8b02c1c`（未 push）。未部署；未跑真实 Hub JWT /
> native briefcase / 浏览器 cookie jar / 双实例。
> 不勾选 G1 Gate，不宣称多用户/HA。

---

## 1. 目标与验收

### 1.1 用户问题

当前（G1 C2/C3/C6 后）每次页面刷新/断线都会建立**新 session**：旧会话关闭时按
C2b 策略保留 dirty 文件，但新 session 无法复用该文件（per-session 目录 + 所有权
隔离），用户未推送的编辑只能人工找回。`SESSION-ISOLATION-DESIGN.md` §4.5 明确
把“会话恢复（同用户串行复用）”列为 C7。

### 1.2 可观察验收

1. `SESSION_RECONNECT_MODE=off`（默认）行为与 C7 之前逐字一致：不安装握手 hook、
   不发 cookie、关闭即清理；既有 MS 测试全绿。
2. `enforce` 下，同一个已认证主体在 grace 内带有效 cookie 重连 `/ipc`：
   - 复用**同一逻辑 SessionRecord**（同一 sessionId、briefcase 记录、retained 标记、
     写文档 reservation）；
   - 只绑定新 socket；旧 socket/旧请求状态不复用；不自动 push/save/删除；
   - cookie 单次使用并轮换。
3. 以下任一情况都创建**新 session**，且旧文件不跨主体/不跨 session：
   - 无 cookie、未知/过期 cookie、grace 到期、主体不符、session 已撤销/已关闭；
   - 旧 socket 仍 OPEN（旧写者仍存在）或旧 session 仍 `active`；
   - 本实例上有其他 session 持有该文档的 writable reservation 或写租约。
4. `shadow` 执行同样的 token/主体/grace 校验并记录 `would reattach` / 拒绝原因，
   但**不重接**（仍新建 session），不消耗 token。
5. 重连 cookie 只用于会话连续性，不是 bearer 凭据：升级仍由既有 JWT/cookie 校验；
   它不出现在 query/IPC/HTTP RPC 中。
6. 无第二条会话状态机：draining 只是 `SessionState` 的一个阶段，仍走
   `SessionRegistry`/`SessionContext`/`releaseSession`/既有清理路径。
7. 单元 + 传输 canary 覆盖 CR-02/03/04/06；C5/CR-05 明确 BLOCKED。

### 1.3 非目标

- 不做外部 lease/fencing 实现（C5 只做设计 + 最小启动守卫，见 §5.5）。
- 不做 process-per-document actor、进程迁移、跨 MS 实例 reattach。
- 不做“把 retained 文件迁移给新逻辑 session”；本切片只重接同一逻辑 session。
- 不做 beforeunload 提示、SPA 跨 scope URL 直开、多标签共享 undo。
- 不改 `BriefcaseDownloadResult`/`LubanIpcInterface`/shared 版本；不新增 RPC。
- 不自动 push；不扩大 undo 深度；不把 reload 变成“无感编辑”。
- 不宣称多用户、HA、生产 SLA；不勾 G1 Gate。

---

## 2. 复用矩阵

| 需求能力 | 候选复用（现状） | 覆盖度 | 决策 | 不新建的理由 |
|---|---|---|---|---|
| 连接身份/主体 | `modeling-server/src/middleware/wsAuth.ts`：`verifyWsUpgrade`、`resolvePrincipalFromRequest`、`authPrincipalSymbol` | 完整 | **复用**。重连 token 只在该校验成功后读取 | 禁止第二套认证；token 不是凭据 |
| 会话/所有权/单写 reservation | `session/SessionRegistry.ts`：`SessionRecord`、`briefcases`、`reservedDocIds`、`retainedFiles`、`writableOwner` | 完整 | **扩展**：`state` 加 `draining`；`connection` 可重新绑定；新增 `peek/drainSession/reattachSession` | 不复制注册表；仍一个状态权威 |
| 每消息上下文 | `session/SessionContext.ts`（ALS）+ `session/ipcBridge.ts` | 完整 | **复用**；新 socket 走同一 `connectIpcWithSession` | 不新建 per-connection 状态机 |
| 会话建立/关闭 | `session/sessionLifecycle.ts`：`establishSession`/`releaseSession` | 完整 | **扩展**：先尝试 reattach；close 先进入 draining，grace 到期再走原清理 | 清理/租约/资源释放只保留一份 |
| 文件所有权/保留策略 | `session/BriefcaseFiles.ts`、`PathGuard.ts`、`sessionCleanup` | 完整 | **复用**：draining 期间不动文件/目录；到期仍按 dirty/clean 策略 | 不改 per-session 路径边界 |
| 写租约 | `feature/WriteLease.ts`：稳定 docId、TTL、`assertHeld` | 完整 | **复用** + 新增只读 `holderSessionId(docId)` 供 reattach 冲突检查 | 不新建锁；不实现 C5 |
| 断线撤销 | `session/wsSessionRevalidation.ts`（`authRevoked` 4401） | 完整 | **复用**：`authRevoked` 禁止 drain/reattach 并失效 token | 撤销优先级不被重连绕过 |
| WS 握手响应头 | `ws` 7.5 `WebSocketServer` 的 `'headers'` 事件；express-ws 的 `getWss()` | 完整 | **复用**（唯一可在 101 上写 `Set-Cookie` 的标准接缝） | 不自造握手/代理层 |
| Cookie 解析 | 既有 `wsAuth.extractTokenFromCookie` 风格（`luban_cad_auth`） | 形态可复用 | **新建独立 cookie 名/解析**（`luban_cad_reconnect`），不解析认证 cookie | 认证 cookie 是 URL-encoded JSON；重连 token 是 opaque 随机值，语义不同 |
| 配置/开关 | `config.ts` zod schema + `superRefine` | 完整 | **扩展**：`SESSION_RECONNECT_MODE`、`SESSION_RECONNECT_GRACE_MS`、`EXTERNAL_LEASE_MODE`、`MS_INSTANCE_COUNT` | 沿用 fail-fast/非法组合拒绝 |
| 日志/脱敏 | `utils/logger`、`logSanitize` | 完整 | **复用**：只记 sessionId/原因/remainingMs；不记 token/cookie | 不引入新泄漏面 |

**结论**：复用既有连接身份、会话注册表、文件所有权、租约和清理路径；新增仅限
“token 表 + 握手 cookie + draining 状态 + reattach 判定”。无第二认证根、无第二
状态机、无公共契约变化。

---

## 3. 精确变更

### 3.1 新增

| 文件（MS 相对路径） | 内容 | 关键约束 |
|---|---|---|
| `src/session/sessionReconnect.ts` | `ReconnectTokenStore`（32B 随机 token、仅存 SHA-256、session 绑定、单次/轮换、principal+tenant 绑定、24h 绝对上限、pending 60s 清扫）；cookie 构建/解析；`installReconnectCookieIssuer(wss)`（`headers` 事件）；`reconnectMode()` | token 不落日志/不返回客户端；未绑定 token 不可用；`Set-Cookie: HttpOnly; SameSite=Strict; Path=/`，HTTPS 才加 `Secure` |
| `src/session/deploymentGuard.ts` | C5 最小守卫纯函数 | `EXTERNAL_LEASE_MODE!=off` 或 `MS_INSTANCE_COUNT>1` → 拒绝可写启动 |
| `src/session/sessionReconnect.test.ts` | token/cookie 单测 | 哈希存储、grace/过期、主体、轮换、sweep、header 属性 |
| `src/session/sessionReattach.test.ts` | CR-02/03/04/06 单测 | 同 session/文件、旧连接解绑、旧 request 状态不存在、跨主体拒绝、token 丢失、stale close、OPEN socket 延迟 drain、grace 过期 |
| `src/session/sessionReconnectShadow.test.ts` | shadow 单测 | would-reattach 日志 + 仍新建 session + 不消耗 token |
| `src/session/sessionReconnectOff.test.ts` | off 回滚单测 | 立即 finalize、dirty 保留、无 draining |
| `src/session/deploymentGuard.test.ts` | C5 守卫单测 | 4 种 shape |

### 3.2 修改

| 文件 | 变更 | 兼容性 |
|---|---|---|
| `src/config.ts` | 新增 `SESSION_RECONNECT_MODE`（默认 off）、`SESSION_RECONNECT_GRACE_MS`（默认 60000，1s–1h）、`EXTERNAL_LEASE_MODE`（默认 off）、`MS_INSTANCE_COUNT`（默认 1）；reconnect != off 要求 isolation != off | 只增可选配置，默认行为不变 |
| `src/session/SessionRegistry.ts` | `SessionState` 加 `draining`；`connection` 可重新绑定；`reconnectGraceUntil`；`peek()`、`drainSession()`、`reattachSession()`；close 清理 connection 绑定 | 所有 guard 仍只认 `active` |
| `src/session/sessionLifecycle.ts` | reattach 判定、draining、grace timer、`finalizeSession` 拆分、socket 身份/stale close/OPEN 延迟 drain；lease 在 drain 时释放、文件/DB 保留 | `off` 路径等价原函数 |
| `src/feature/WriteLease.ts` | `holderSessionId(docId)` | 只读方法 |
| `src/main.ts` | 捕获 `enableWs` 返回值；mode != off 时安装 header hook + sweeper + 显式启动告警；`releaseSession(session, ws)`；启动前调用 C5 守卫 | `off` 不安装 hook |
| `src/feature/WriteLease.test.ts`、`src/config.test.ts` | 新方法/新开关覆盖 | — |

### 3.3 状态机

```text
active --close/error(socket no longer OPEN)--> draining (grace)
draining --valid cookie + same principal + no competing writer (enforce)--> active (new socket)
draining --grace expiry / final close--> closed (原 cleanup)
active --close with no token / off / revoked--> closed (原 cleanup)
```

`draining` 期间没有任何连接可派发消息；`SessionContext.require()` 只接受 `active`。
不新增消息/请求状态；旧 requestId 属于旧前端页面，服务端没有可“解析”的映射。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| modeling-server | 无变化（内部配置/cookie） | 无 | 无 native 改动；使用 `ws` 既有 `headers` 事件 | 新增 7 文件（2 源 + 5 测试）/28 例 + 全量 | 需重建/重启 MS |
| shared | 无 | 无 | 无 | — | 不发布 |
| web/viewer/editor | 无 | 无 | 无 | 不跑（无改动） | 不发布 |
| itwinjs-core | 无 | 无 | 无 | — | 不发布 |
| imodelhub-services / webhook-agent | 无 | 无 | 无 | — | 不发布 |

- 发布顺序：MS 单仓即可；`off` 默认，无需前端配合。
- 浏览器通过同源代理（dev `/ipc` → MS，部署 nginx 单入口）自动携带 cookie；
  跨源直连 MS 的部署形态需另行验证（本切片未支持/未验证）。
- 真实 Hub 撤销（4401）优先：`authRevoked` 的 session 不进入 draining。

---

## 5. 数据/事务/安全

### 5.1 事实源

- 会话权威仍是 `SessionRegistry` 的内存记录；reconnect token 是**辅助索引**，
  不复制 briefcase/所有权数据。
- token 表只存 `sha256(token) → {userId, tenantId?, sessionId?, issuedAt,
  drainUntil?}`；raw token 只在握手响应出现一次。
- 文件事实源不变（per-session `.bim` + manifest/registry）；本切片不移动、不复制、
  不删除文件。

### 5.2 事务边界

- 不新增建模事务；不改变 `BriefcaseTxns`/`saveChanges`/`onCommitted`。
- drain 时只 `dropOwner`（abandon 编辑命令）和释放写租约；**不** save/push。
- grace 到期走既有 `finalizeSession`：close DB（保存本地待提交内容）、保留 dirty、
  删除 clean；与原 C2b 行为一致。
- 重连后的编辑仍走原 FeatureOp/直改/IPC 管道；本切片不提供旁路。

### 5.3 安全

- 重连 token 不是认证：升级仍要 JWT/cookie 通过 `verifyWsUpgrade`；token 只在
  主体已解析后读取。
- 绑定：`userId` 必须一致；双方都有 `tenantId` 时必须一致；主体不符 →
  `principal-mismatch`，新建 session。
- 单次/轮换：reattach 时旧 token 失效；握手为本次升级签发新 token。
- 撤销：`authRevoked`（4401）不 drain/不 reattach，并 invalidate token。
- 不跨主体文件：per-session 目录 + `assertSessionFileScope` 双重保证；
  新 session 的 `downloadBriefcase` 只会在自己的目录创建新文件。
- 不双写：reattach 前检查 registry writable reservation 与 local write lease；
  旧 socket 仍 OPEN 时不 drain；drain 时保留 registry reservation，直到 grace 结束。
- 日志/证据：不记 token、cookie、Authorization、Hub handle；canary 只打印布尔/
  属性。

### 5.4 配置校验

- `SESSION_RECONNECT_MODE != off` 且 `SESSION_ISOLATION_MODE=off` → 启动失败
  （reattach 依赖服务端 session 所有权）。
- 非法 grace/mode/instance 值 → zod fail-fast。
- 不改任何既有默认值。

### 5.5 C5 边界（本轮唯一 C5 代码）

- `EXTERNAL_LEASE_MODE!=off`（未实现）或 `MS_INSTANCE_COUNT>1`（进程内租约无法
  防双写）→ `main()` 在初始化前 fail-closed 退出。默认 off/1，行为不变。
- 这不是外部 lease 实现，不构成 C5 完成；LS-01..LS-07 在
  `SESSION-ISOLATION-DESIGN.md` §6.6.8 标记 BLOCKED。
- 未跑双实例；守卫只按部署层显式配置判断，不做自动发现。

---

## 6. 性能与渲染

- 握手：一次 32B `randomBytes` + SHA-256 + 一个 `Set-Cookie` 头；无 Hub 调用、
  无文件 I/O、无 native。
- 消息/编辑路径：`off` 零新增；`shadow/enforce` 只在升级/关闭/重连时执行，
  reattach 冲突检查为 O(该 session 的 briefcase 数)。
- 定时器：每 draining session 一个 `setTimeout`（unref），到期清理；token sweeper
  10 分钟一次（unref）。
- 渲染：无变化。
- 未做大模型/长会话压力基线。

---

## 7. 测试证据

### 7.1 单元/静态

| 项 | 结果 |
|---|---|
| 新增/修改测试 | 5 个新测试文件（`sessionReconnect`、`sessionReattach`、`sessionReconnectShadow`、`sessionReconnectOff`、`deploymentGuard`）+ `WriteLease`/`config` 各新增 1 例；共新增 28 例 |
| 定向运行 | 7 files / 55 tests passed（含既有 WriteLease/config 用例） |
| 全量 MS | `vitest run --maxWorkers=3`：**180 files / 180 passed；1912 passed + 1 expected fail + 8 skipped（1921）** |
| tsc | `npx tsc --noEmit` 通过 |
| eslint | 所有新增/改动文件 0 error（`config.ts` 的 zod 弃用/console 为既有基线，未新增） |
| 全量说明 | 默认并发在本机出现 native worker OOM/`Worker exited unexpectedly`（base 提交同样复现 FATAL Zone Allocation failed）。4 workers 下 C7 的两次全量运行各出现 1 个**与本切片无关**的 native 重放失败（`CorpusReplay` 的 `elementGeometryRequest` 报 `bad allocation`），该文件单独运行通过；同一 base 提交 4 workers 全量绿。最终以 **3 workers** 得到全绿（1912 + 1 expected + 8 skipped）。这是 native 重放的内存/负载 flake，不是 C7 行为回归；不得把 4-worker 失败当作产品失败，也不得隐藏该 flake。 |

### 7.2 MS-host 传输 canary（非全栈）

真实 MS 进程（`:5498`，源码 `tsx`）+/ipc WS + 本地 stub `/auth/me`（`:5499`）；
无 Docker/live 栈、无真实 Hub/JWT、无 native briefcase、无浏览器。三类模式均验证：

| 模式 | 结果 |
|---|---|
| `enforce` | 101 + `Set-Cookie`（HttpOnly/SameSite=Strict/Path=/，HTTP 无 Secure）；旧 socket 仍开 → `not-draining` 新建；关闭后同 cookie → **同一 sessionId reattach**（remaining 3474ms）+ cookie 轮换；不同主体 → `principal-mismatch` 新建；无/未知 cookie → 新建；grace 到期先 `session closed`，旧 cookie 随后 `unknown-token` |
| `shadow` | 每次握手发 cookie；有效 cookie 记 `would reattach` 但**新建** session |
| `off` | 无 `Set-Cookie`；关闭立即 `session closed`；无 draining |

私有 MS 仓脱敏 canary 归档（2026-11-26）：harness（stub hub/launcher/客户端）、
client JSON（只含布尔/属性）、session 日志摘录、C5 守卫启动路径输出、SHA256SUMS。
C5 守卫真实启动路径：`MS_INSTANCE_COUNT=2` 与 `EXTERNAL_LEASE_MODE=enforce`
均在 native/Hub 初始化前 `startup refused` + exit 1。

### 7.3 未证明（不得宣称）

1. 真实 Hub JWT 验证/撤销窗口与 4401（B1.2 证据，不是本切片）。
2. 真实 briefcase dirty 文件在 reattach 后被 `downloadBriefcase` 幂等复用并
   打开（单测只断言 registry 记录/路径；native canary 待跑）。
3. 真实浏览器 cookie jar、Vite/nginx 对 101 `Set-Cookie` 的转发。
4. TLS `Secure` 分支（HTTP canary 未覆盖）。
5. 真实双页面迟到帧/requestId e2e（CR-06 为单测）。
6. 真实 MS 重启 + native briefcase（CR-04 为 token 丢失模型）。
7. 双实例/外部 lease（C5 BLOCKED）。
8. 多用户生产承诺/HA。

---

## 8. 回滚与发布

- **回滚方式**：`SESSION_RECONNECT_MODE=off` + 重启 MS。无数据/schema 迁移；
  token 表在内存，重启即空；draining timer unref。
- 关闭回滚时不要把“删除会话文件”当同义词：dirty 文件按既有保留策略保留。
- C5 守卫回滚：保持 `EXTERNAL_LEASE_MODE=off` + `MS_INSTANCE_COUNT=1`（默认）。
- 产物/镜像 provenance：本切片未构建/未发布；发布由 release owner 执行。
- 发布门：MS 全量/定向测试 + tsc/eslint；真实栈/浏览器/native 证据未闭环前
  默认 `off`，不对外声明 C7 完成。

---

## 9. 评审结论

- 复用矩阵完成：**是**
- 跨仓影响明确：**是**（仅 MS + 公共文档）
- P0 例外已登记：**否/不需要**（无共享文件、无 query token、无外部服务）
- ADR：**不需要**（无公共契约/schema/native/迁移；WS 内部 cookie 与配置）
- Owner 签字：待 ARB
- 结论：**修改后批准 / 待评审**（首切片默认 off；全量+canary 证据已附，
  真实 Hub/native/浏览器证据与 C5 仍 blocked）
