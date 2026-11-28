# AIRR：G1 C7 — /ipc 会话重连（reconnect/reattach）首切片

- 标题：`SESSION_RECONNECT_MODE=off|shadow|enforce` 的 HttpOnly 重连 cookie、draining 会话窗口与同主体 reattach
- 日期：2026-11-26
- Owner：平台/会话隔离（G1 C7）
- 关联：`SESSION-ISOLATION-DESIGN.md` §3.1/§3.3/§4.5/§4.6/§6.6/§7.1/§8.4；`G1-EXECUTION-PLAN.md` C5/C7；`G1-WAVE2-STATUS-2026-11-23.md` §2 第 6 条（C7 未实现）；`EXCEPTIONS.md`（无新增例外）
- 预计影响仓：私有 `luban-backend/modeling-server` + 公共文档。`shared`/`web`/`editor`/`itwinjs-core`/`imodelhub-services`/`webhook-agent` **不改**。**C7 首切片不改 viewer；T3b 后续在公共 viewer 调用点 `web-initializer.ts` 做 HTTPS `ws`→`wss` 修复（itwinjs-core 未改），见 §7.2d/§9**
- 是否需要 ADR：**否**。不新增公共 RPC/shared 契约/schema/数据迁移/native/渲染/求解器接口；只新增 MS 内部配置、内存 token 表与一个 WS 握手 `Set-Cookie`

> **状态：Owner approved 2026-11-26（owner directive「批准C7」）。P0-04 owner gate closed。**
> 实现以**本地首切片**存在（私有 MS 本地提交，默认 `off`，未 push/未部署）。
> merge/push 仍需单独的集成授权；本批准不包含 enforce/发布授权。
> 真实 Hub JWT / native briefcase / 浏览器 cookie jar / 101 Set-Cookie 转发 /
> 双实例当时仍是未证项，enforce 前必须通过对应 canary（C7-A/C7-B 后部分已
> 闭环，见下）。ARB 未另签（本 AIRR 判定无需 ADR）。
>
> 证据边界：单元 + MS-host 传输 canary（stub `/auth/me`）；当时未跑真实 Hub JWT /
> native briefcase / 浏览器 cookie jar / 101 Set-Cookie 转发 / 双实例。
> 不勾选 G1 Gate，不宣称多用户/HA。
>
> **2026-11-27 C7-A 更新**：真实 Hub JWT + 真实 native briefcase 的隔离全栈 canary
> 已通过（`enforce` 仅设置于 canary 进程环境；默认仍 `off`；legacy 数据面/admin
> 服务账号；无代码变更）。见 §7.2b。
>
> **2026-11-27 C7-B 更新**：真实 Chromium + Vite dev proxy 已证明 101
> `Set-Cookie` 转发、浏览器 jar、grace 内同 session/同文件 reattach、cookie
> 轮换、多标签覆盖与 grace lockout（30/30 记录；其中 2 条断言在 T3b 收紧：
> tabB 服务端 `not-draining` 拒绝与 grace lockout 精确锁文本；HTTP 分支未重跑）；
> 临时 nginx TLS + 真实浏览器 wss 证明 `Secure` 分支并完成 Secure cookie
> 重连/轮换（11 条记录中 1 条为 log-backed wait；T3b 隔离重跑修正后 12/12
> 独立断言）。见 §7.2c。
> **2026-11-27 P1-P2-T3b 更新**：生产 web build 的 HTTPS `ws://` 缺陷已在
> viewer 调用点最小修复（`web-initializer.ts:134`；itwinjs-core 未改），真实
> HTTPS UI 登录 + app 自身 `wss://`/101/Secure/native editor/grace reattach
> 22/22，隔离最小 TLS 12/12。见 §7.2d。tracked deployment compose / 生产 PKI /
> >24h / 双实例-C5 / CR-04 / CR-06 迟到帧 / pending-txn 崩溃窗口仍未证；不勾
> G1、不宣称 C7 完成或 enforce/HTTPS 可部署。
>
> **2026-11-28 P1-P3-T1 更新**：在隔离 `p1-phase3-t1` 中用**tracked release-edge
> 模板**（`deploy/release/nginx.conf` + `nginx-tls.conf.template`，临时自签
> localhost 证书/域名/secret）+ 生产 web dist + 真实 Hub/WA/MS/native 证明 app
> 自身 `wss://`/101/Secure/native editor/grace 同 session reattach（29 recorded
> pass/1 fail：27 independent + 1 informational + 1 duplicate；唯一 fail 是
> `/login` SPA HTML 无 `Cache-Control`，非 C7/代理失败，低优先级）；应用
> 24 个 tile 请求（18 initial + 6 reattach）全部 403（未签名 fail-closed），
> **渲染未证**。同一
> 隔离栈补 CR-04（真实 MS 重启，21/21）、CR-06（真实双页面迟到帧，16/16）与
> pending-txn 崩溃窗口（24/24）。见 §7.2e。tracked release compose/生产 PKI/
> tile 签名/逐用户 Hub ACL/多用户仍 open；默认仍 `off`，不勾 G1、不宣称 C7
> 完成或 enforce/HTTPS 可部署。

---

## 1. 目标与验收

### 1.1 用户问题

当前（G1 C2/C3/C6 后）每次页面刷新/断线都会建立**新 session**：旧会话关闭时按
C2b 策略保留 dirty 文件，但新 session 无法复用该文件（per-session 目录 + 所有权
隔离），用户未推送的编辑只能人工找回。`SESSION-ISOLATION-DESIGN.md` §4.5 明确
把“会话恢复（同用户串行复用）”列为 C7。

### 1.2 可观察验收

1. `SESSION_RECONNECT_MODE=off`（默认）保持 C7 之前的 release-on-close 行为：
   不安装握手 hook、不发 cookie、关闭即清理；既有 MS 测试全绿。OPEN-socket 延迟
   drain 仅适用于非 `off` 模式（shadow 仍立即 finalize；本切片实际仅 `enforce`
   触发），不应用于 `off`，避免改变旧错误路径。
2. `enforce` 下，同一个已认证主体在 grace 内带有效 cookie 重连 `/ipc`：
   - 复用**同一逻辑 SessionRecord**（同一 sessionId、briefcase 记录、retained 标记、
     写文档 reservation）；
   - 只绑定新 socket；旧 socket/旧请求状态不复用；不自动 push/save/删除；
   - cookie 单次使用并轮换。
3. 以下任一情况都创建**新 session**，且旧文件不跨主体/不跨 session：
   - 无 cookie、未知/过期 cookie、grace 到期、主体不符、session 已撤销/已关闭；
   - 旧 socket 仍 OPEN（旧写者仍存在）或旧 session 仍 `active`；
   - 本实例上有其他 session 持有该文档的 writable reservation 或写租约。
4. `shadow` 在 close 时记录 `would retain for reconnect` / 无可用 token，然后
   **立即 finalize**：不 drain、不保留 writable reservation、不设 grace timer、
   不重接；升级仍新建 session。cookie 与日志是 shadow 唯一的新增面。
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
| `src/session/sessionReconnect.ts` | `ReconnectTokenStore`（32B 随机 token、仅存 SHA-256、session 绑定、单次/轮换、principal+tenant 绑定、24h 绝对上限、pending 60s 清扫、`canDrain`）；cookie 构建/解析；`installReconnectCookieIssuer(wss)`（`headers` 事件）；`reconnectMode()` | token 不落日志/不返回客户端；未绑定/过期 token 不可用；`Set-Cookie: HttpOnly; SameSite=Strict; Path=/ipc`（只有 `/ipc` 读取），HTTPS 才加 `Secure` |
| `src/session/deploymentGuard.ts` | C5 最小守卫纯函数 | `EXTERNAL_LEASE_MODE!=off` 或 `MS_INSTANCE_COUNT>1` → 拒绝可写启动；无 `writable:false` 旁路 |
| `src/session/sessionReconnect.test.ts` | token/cookie 单测 | 哈希存储、grace/过期、`canDrain`、主体/tenant 不对称规则、轮换、sweep、header 属性、`Path=/ipc` |
| `src/session/sessionReattach.test.ts` | CR-02/03/04/06 单测（含负例） | 同 session/文件、旧连接解绑、旧 request 状态不存在、跨主体/跨 session principal、token 丢失、stale close、OPEN socket 延迟 drain、grace/24h 过期、无 token 不锁、writer conflict（registry/lease）、authRevoked、多标签 cookie 覆盖、pending txn 保留与延迟 close |
| `src/session/sessionReconnectShadow.test.ts` | shadow 单测 | close 记录 would-retain 后立即 finalize；另一 session 可立刻 reserve；不 drain/不保留 |
| `src/session/sessionReconnectOff.test.ts` | off 回滚单测 | 立即 finalize、dirty 保留、无 draining；OPEN error 路径仍立即释放 |
| `src/session/deploymentGuard.test.ts` | C5 守卫单测 | 4 种 shape + 运行时多余 `writable:false` 不生效 |

### 3.2 修改

| 文件 | 变更 | 兼容性 |
|---|---|---|
| `src/config.ts` | 新增 `SESSION_RECONNECT_MODE`（默认 off）、`SESSION_RECONNECT_GRACE_MS`（默认 60000，1s–1h）、`EXTERNAL_LEASE_MODE`（默认 off）、`MS_INSTANCE_COUNT`（默认 1）；reconnect != off 要求 isolation != off | 只增可选配置，默认行为不变；shadow 描述为 close 观察后立即 finalize |
| `src/session/SessionRegistry.ts` | `SessionState` 加 `draining`；`connection` 可重新绑定；`reconnectGraceUntil`；`peek()`、`drainSession()`、`reattachSession()`；close 清理 connection 绑定 | 所有 guard 仍只认 `active` |
| `src/session/sessionLifecycle.ts` | reattach 判定、draining（仅 enforce，且 token 未过期）、grace timer、`finalizeSession` 拆分、session principal 二次断言、authRevoked 立即 finalize、shadow close 只记录后立即 finalize、socket 身份/stale close/OPEN 延迟 drain（仅非 off）；lease 在 drain 时释放、文件/DB 保留 | `off` 保持 release-on-close（含 error 路径）；shadow 不 drain |
| `src/feature/WriteLease.ts` | `holderSessionId(docId)` | 只读方法 |
| `src/main.ts` | 捕获 `enableWs` 返回值；mode != off 时安装 header hook + sweeper + 显式启动告警；`releaseSession(session, ws)`；启动前调用 C5 守卫 | `off` 不安装 hook |
| `src/feature/WriteLease.test.ts`、`src/config.test.ts` | 新方法/新开关覆盖 | — |

### 3.3 状态机

```text
enforce:
active --close/error(socket no longer OPEN) + usable token--> draining (grace)
draining --valid cookie + same principal + same session principal
          + no competing writer--> active (new socket)
draining --grace expiry / final close / revoked--> closed (原 cleanup)
active --close with no usable token (absent or >24h)--> closed (原 cleanup)

shadow: active --close--> log would-retain --> closed immediately (no drain)
off:    active --close/error--> closed immediately (legacy release)
```

`draining` 期间没有任何连接可派发消息；`SessionContext.require()` 只接受 `active`。
draining 保留 registry writable reservation（最多 grace），因此若客户端实际拿不到
cookie（多标签覆盖/代理未转发 101 Set-Cookie），该文档在 grace 内会被锁定——这是
enforce 的已知代价，见 §7.3。shadow/off 不保留 reservation。

不新增消息/请求状态；旧 requestId 属于旧前端页面，服务端没有可“解析”的映射。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| modeling-server | 无变化（内部配置/cookie） | 无 | 无 native 改动；使用 `ws` 既有 `headers` 事件 | 新增 7 文件（2 源 + 5 测试）/41 例 + 全量 | 需重建/重启 MS；**owner 已批 2026-11-26；默认 off；真实栈 canary 未闭环前不得启用/发布** |
| shared | 无 | 无 | 无 | — | 不发布 |
| web/viewer/editor | 无（T3b 例外：viewer 调用点 https→wss，itwinjs-core 未改） | 无 | 无 | C7 首切片不跑；T3b viewer 定向 19/19 + 全量 167/167 | 不发布 |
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
- drain 时只 `dropOwner`（abandon 编辑命令）和释放写租约；**不** save/push，
  **不** `db.close()`。这是刻意选择：`BriefcaseDb.close()` 会把 pending txns 写入
  文件并可能使 finalize 误判为 clean；保留打开句柄可让同 session 重连继续使用其
  内存事务栈。代价是 **grace 窗口内进程崩溃会丢失未落盘的 pending txns**（pre-C7
  在 close 时就 flush）。若未来引入安全的 checkpoint/flush，必须同时保留 dirty
  标记，不能“save 后 close 即 clean”。
- grace 到期/不重连走既有 `finalizeSession`：close DB（保存本地待提交内容）、
  保留 dirty、删除 clean；与原 C2b 行为一致。
- shadow 不进入 draining，close 直接走 `finalizeSession`（同 off）。
- 重连后的编辑仍走原 FeatureOp/直改/IPC 管道；本切片不提供旁路。

### 5.3 安全

- 重连 token 不是认证：升级仍要 JWT/cookie 通过 `verifyWsUpgrade`；token 只在
  主体已解析后读取。
- 绑定：`userId` 必须一致。token 若在签发时带 `tenantId`，重连主体必须提供相同
  tenant；缺失视为 `principal-mismatch`（不允许更宽的主体继承 tenant-bound 会话）。
  签发时无 tenant 的 token 可被带 tenant 的主体使用（Hub 当时未提供 tenant）。
  reattach 前还会对 `SessionRecord.principal` 做同规则的二次断言，防御注册表/构造
  异常。
- 单次/轮换：reattach 时旧 token 失效；握手为本次升级签发新 token。
- 撤销：`authRevoked`（4401）不 drain；若已处于 draining，重连尝试会立即
  `finalizeSession` + invalidate token + 新 session，不保留 reservation。
- 不跨主体文件：per-session 目录 + `assertSessionFileScope` 双重保证；
  新 session 的 `downloadBriefcase` 只会在自己的目录创建新文件。
- 不双写：reattach 前检查 registry writable reservation 与 local write lease；
  旧 socket 仍 OPEN 时不 drain（仅非 off）；drain 时保留 registry reservation，
  直到 grace 结束（grace lockout 见 §7.3）。
- Cookie 仅 `Path=/ipc`，不发给 `/ws`、`/rpc`、`/api` 或同源 Hub 代理路由；
  `Secure` 依赖直连 TLS 或 nginx 正确设置 `X-Forwarded-Proto: https`。
- 日志/证据：不记 token、cookie、Authorization、Hub handle；canary 只打印布尔/
  属性。

### 5.4 配置校验

- `SESSION_RECONNECT_MODE != off` 且 `SESSION_ISOLATION_MODE=off` → 启动失败
  （reattach 依赖服务端 session 所有权）。
- 非法 grace/mode/instance 值 → zod fail-fast。
- 不改任何既有默认值。

### 5.5 C5 边界（本轮唯一 C5 代码）

- `EXTERNAL_LEASE_MODE!=off`（未实现）或 `MS_INSTANCE_COUNT>1`（进程内租约无法
  防双写）→ `main()` 在 `initializeBackend`/`IModelHost.startup` 前 fail-closed
  退出。默认 off/1，行为不变。native 模块是静态导入，但宿主未启动。
- 这不是外部 lease 实现，不构成 C5 完成；LS-01..LS-07 在
  `SESSION-ISOLATION-DESIGN.md` §6.6.8 标记 BLOCKED。释放语义（`expires_at=now()`、
  旧 holder 立刻 Fenced、新 holder 立即 epoch+1）与独立 lease DB 夹具已写入设计。
- 未来只读副本不得通过调用方 `writable:false` 绕过守卫（函数不接受该参数）。
- 未跑双实例；守卫只按部署层显式配置判断，不做自动发现。

---

## 6. 性能与渲染

- 握手：一次 32B `randomBytes` + SHA-256 + 一个 `Set-Cookie` 头；无 Hub 调用、
  无文件 I/O、无 native。
- 消息/编辑路径：`off` 零新增；`shadow` 只在升级/关闭时增加 cookie/日志；
  `enforce` 只在升级/关闭/重连时执行，reattach 冲突检查为 O(该 session 的
  briefcase 数)。
- 定时器：仅 enforce 的 draining session 一个 `setTimeout`（unref）；shadow 不设；
  token sweeper 10 分钟一次（unref）。
- Cookie 仅 `Path=/ipc`，不会附加到 `/ws`、`/rpc`、`/api` 或同源 Hub 代理请求。
- 渲染：无变化。
- 未做大模型/长会话压力基线。

---

## 7. 测试证据

### 7.1 单元/静态

| 项 | 结果 |
|---|---|
| 新增/修改测试 | 5 个新测试文件（`sessionReconnect`、`sessionReattach`、`sessionReconnectShadow`、`sessionReconnectOff`、`deploymentGuard`）+ `WriteLease`/`config` 各新增 1 例；共新增 **41** 例（base 1883 → 执行 1924） |
| 定向运行 | 7 files / 67 tests passed（含既有 WriteLease/config 用例） |
| 全量 MS | `vitest run --maxWorkers=3 --exclude src/feature/CorpusReplay.test.ts`：**179 files / 179 passed；1918 passed + 1 expected fail + 8 skipped（1927）**；完整 180 files 运行时仅 `CorpusReplay` 的 native `bad allocation` 失败 |
| tsc | `npx tsc --noEmit` 通过 |
| eslint | 所有新增/改动文件 0 error（`config.ts` 的 zod 弃用/console 为既有基线，未新增） |
| 全量说明 | 默认并发在本机出现 native worker OOM/`Worker exited unexpectedly`。`CorpusReplay`（`elementGeometryRequest` → `bad allocation`）是**环境性 native flake**：同一失败在**未改动的 base 提交**上复现；该文件曾单独通过，也曾 2/3 workers 失败。最终排除该文件得到 179/179 文件、1918+1+8 全绿；本切片新增测试全部通过。不得把该 flake 当作产品失败，也不得隐藏。 |

### 7.2 MS-host 传输 canary（非全栈）

真实 MS 进程（`:5498`，源码 `tsx`）+/ipc WS + 本地 stub `/auth/me`（`:5499`）；
无 Docker/live 栈、无真实 Hub/JWT、无 native briefcase、无浏览器。三类模式均验证：

| 模式 | 结果 |
|---|---|
| `enforce` | 101 + `Set-Cookie`（HttpOnly/SameSite=Strict/**Path=/ipc**，HTTP 无 Secure）；旧 socket 仍开 → `not-draining` 新建；关闭后同 cookie → **同一 sessionId reattach**（remaining 3474ms）+ cookie 轮换；不同主体 → `principal-mismatch` 新建；无/未知 cookie → 新建；grace 到期先 `session closed`，旧 cookie 随后 `unknown-token` |
| `shadow` | 每次握手发 cookie；close 记 `would retain for reconnect ... finalizing immediately (no drain)`，随后 `session closed`；无 draining、无 grace 保留；下一次连接新建 session |
| `off` | 无 `Set-Cookie`；关闭立即 `session closed`；无 draining；OPEN-socket error 也立即释放（不应用 enforce 延迟） |

私有 MS 仓脱敏 canary 归档（2026-11-26）：harness（stub hub/launcher/客户端）、
client JSON（只含布尔/属性）、session 日志摘录、C5 守卫启动路径输出、SHA256SUMS。
C5 守卫真实启动路径：`MS_INSTANCE_COUNT=2` 与 `EXTERNAL_LEASE_MODE=enforce`
均在 `initializeBackend`/`IModelHost.startup` 前 `startup refused` + exit 1
（native 模块静态导入，但宿主未启动）。harness 路径已参数化
（`MODELING_SERVER_DIR`/`CANARY_CACHE_ROOT`），无开发者绝对路径。

### 7.2b C7-A 真实 Hub JWT + native briefcase 隔离 canary（2026-11-27）

隔离全栈：fresh Postgres/Hub（`migration:bootstrap` 59/59）→ 真实
webhook-agent baseline → 真实 MS 宿主进程（`dist/main.js`，源码分支
`p1-phase2-20261126` @ `d16af64`，**未改 MS 代码**）→ 真实 Hub 用户 A/B JWT →
真实 CloudSqlite briefcase 下载/`BriefcaseDb.open`/FeatureOp 编辑/reopen。
`SESSION_RECONNECT_MODE=enforce`、grace 30 s 只存在于该进程 env；默认 `off`
未改。数据面为 **legacy admin 服务账号 + shared key**（`AUTH_OBO_MODE=off`、
attribution/B3 off），因此本轮证明的是 **MS 以已验证 JWT 主体为边界的会话隔离**，
不是 Hub 侧 per-user briefcase ACL。

| 场景 | 实测 |
|---|---|
| 真实 Hub JWT + native 下载/打开/编辑 | 101 + `Set-Cookie`（HttpOnly/SameSite=Strict/`Path=/ipc`，HTTP 无 Secure）；真实 Hub briefcase id（本地 session 目录）；`acquireWriteLease`/`applyFeatureOp insertSketch` 成功；`listSketches=1`；Hub changeset 数保持 `[1]`（无 auto-push） |
| 旧 socket 仍 OPEN + 同 cookie | `not-draining` 新建 session；该 session 的 rw 下载被 `DocumentLocked`；旧 socket 仍可读 |
| 关闭→draining→grace 内重连 | `session reattached: session=<S1> remainingMs≈29.9s`；**同一 sessionId/路径/briefcaseId**；cookie 轮换；`openBriefcase` 重开同一文件；原 sketch 仍在；重连后再次写 FeatureOp 成功且仍不 push |
| 旧 requestId | 新 socket 在首个请求前 0 个 type-3 响应帧；服务端无请求表（CR-06 单测）；真实双页面迟到帧未跑 |
| 旧 cookie 单次使用 | 第一次 reattach 用过的 cookie 在下一次 draining 中为 `unknown-token` |
| 异主体（B JWT + A cookie） | `principal-mismatch` 新建；B rw 下载 `DocumentLocked`；B 读 A 文件 `SessionOwnership 403`；**未把 A 文件交给 B** |
| 竞争者持写租约 | 真实 session B 对同一 docId `acquireWriteLease` 成功；A reattach 被拒（`document write lease is held by another session`）；B 释放后 A 重连成功 |
| 竞争者持 reservation | A draining 期间 B 的 rw 下载被 `DocumentLocked`（S1 保留 reservation）；A 侧的 registry-owner 冲突不可由外部 API 注入，仍为单测 |
| 无/未知/过期 cookie | 无 cookie 新建；未知 cookie `unknown-token` 新建；grace 到期后轮换 cookie `unknown-token` 新建；>24h 绝对过期仅单测 |
| authRevoked | 真实 Hub `POST /auth/logout` → MS session-status 探测 → socket **4401**；session 直接 finalize（无 draining）；旧 JWT `/auth/me` 401；JWT+cookie 重连 HTTP 401 |
| grace 到期 | 30 s 后 `session closed … briefcases=1 retained=1`；4 MiB dirty 文件保留；OpLog 2 条 `insertSketch`，author=`userId 3/session S1/briefcase 7`；Hub changesets 仍 `[1]` |

最终 client 断言 **60/60 pass**；私有 MS 仓脱敏归档（路径不公开；
P1-P2-T2；client JSON、session 日志摘录、OpLog、Hub changeset 计数、
retained file SHA-256、secret scan、harness 占位）。定向单测
6 files/62 tests（reconnect/reattach/off/shadow/deploymentGuard/config）通过。

**未证（2026-11-27 更新）**：~~真实浏览器 cookie jar 与 Vite/nginx 对
101 `Set-Cookie` 的转发；TLS `Secure`~~ 已由 §7.2c/§7.2d 实测（含 app HTTPS
路径 22/22）；剩余：真实双页面迟到帧/requestId e2e；>24h 绝对过期；
双实例/外部 lease（C5）；逐用户 Hub briefcase ACL；grace 内进程崩溃的
pending-txn 丢失窗口；tracked deployment compose 与生产 PKI。
**观察（非 C7，未修）**：Part Studio registry 的内部 auto-push 不清理 session
`commitCount`，setup session 会保留一个已推送的 clean 文件；C7 测试 session 的
`retained=1` 是真实 dirty（OpLog 可证）。

### 7.2c C7-B 真实浏览器 / Vite / nginx 101 Set-Cookie + grace lockout canary（2026-11-27）

隔离全栈 `p1-phase2-c7b`：fresh Hub（`migration:bootstrap` 59/59）→ 真实
webhook-agent baseline → 真实 MS 宿主进程（分支 `p1-phase2-20261126` @
`dfecb9a`，**无 MS 代码改动**）→ 真实 Hub 用户 A JWT → 真实 Chromium
（Playwright 1.63，CDP 抓 101 握手/Set-Cookie，浏览器 cookie jar）。
`SESSION_RECONNECT_MODE=enforce`、grace 30 s 只在 canary 进程 env；默认
`off` 未改。数据面仍为 legacy admin 服务账号（OBO/B3 off），本轮证明的仍是
MS 会话边界，不是 Hub per-user ACL。

**HTTP 分支（真实 web app — Vite dev proxy）**：`corepack pnpm@10 exec vite
--config <temporary untracked config>`（覆盖 proxy target 与 host/port，tracked
`vite.config.ts` 未改）；真实表单登录用户 A → 打开 Part Studio → `/ipc`
经 Vite `ws:true` 代理到 MS。**30/30 client 断言记录**（其中 tabB 服务端
`not-draining` 与 grace lockout 精确锁文本两条断言在 T3b 收紧；HTTP 分支
未重跑，原始 body/console/MS 日志已含对应证据）：

| 场景 | 实测 |
|---|---|
| 101 Set-Cookie 转发 | 101 响应含 `set-cookie`；Chromium jar 存储 `luban_cad_reconnect`：`Path=/ipc; HttpOnly; SameSite=Strict`，HTTP **无 Secure**；jar 值与 101 值一致 |
| grace 内 close/reopen | 旧 socket 关闭 → `session draining … graceMs=30000`；新页面发送旧 cookie；MS `session reattached: session=<S1>`；**同一 sessionId、同一 session briefcase 文件（内部 key 不公开）、同一 Part Studio scope**；101 轮换 cookie 并存入 jar |
| 多标签 cookie 覆盖 | 第二个标签的 101 覆盖共享 jar；MS 记录 `token rejected (not-draining); creating a new session`，新建 S2 |
| grace lockout | 关闭第一标签后，第二标签的 jar 只有 S2 token（无 S1 cookie）；第二标签在 drain 后 **4.0 s** 打开同一 Part Studio，UI 显示 `document is locked by another active session`（`DocumentLocked`，在 30 s grace 内） |
| grace 到期后 | S1 `session closed`；第二标签成功打开**同一 Part Studio** |

MS 日志同时显示 reattach 后重开同一 session briefcase 文件（内部 key 不公开），
不是仅逻辑 session 重接。

**TLS 分支（临时 nginx TLS + 真实浏览器 WebSocket）**：临时自签 nginx 在
`https://localhost:15443` 终止 TLS；`/ipc` 直连 MS 并设置
`X-Forwarded-Proto: https`（与 `deploy/default.conf.template` 的 `/ipc`
指令同形）；根路径服务生产 web build。真实 Chromium 从 HTTPS 页面打开
`wss://localhost:15443/ipc`（带真实 Hub auth cookie）→ **101 +
`Set-Cookie: …; Path=/ipc; HttpOnly; SameSite=Strict; Secure`**；jar
`secure:true`；grace 内重开由浏览器发送 Secure cookie，MS reattach 同一
session，101 轮换 Secure cookie（**11 条记录中 1 条为 log-backed wait；
T3b 隔离最小 TLS 重跑修正后 12/12 独立断言**，见 §7.2d）；nginx `/ipc`
日志为 `101 up=websocket conn=Upgrade`。

**发现（非 C7/代理缺陷；已由 P1-P2-T3b 最小修复，见 §7.2d）**：生产 web
build 在 HTTPS 下仍把 IPC URL 构造成 `ws://`——调用点
`packages/viewer/src/host/web-initializer.ts:134` 使用上游
`LocalhostIpcApp.buildUrlForSocket`，后者硬编码 `url.protocol="ws"`
（itwinjs-core `core/frontend/src/LocalhostIpcApp.ts:87`）。浏览器实际请求
`ws://localhost:15443/ipc`，TLS 端口返回 nginx
`400 The plain HTTP request was sent to HTTPS port`，Secure auth cookie 不会
随 `ws://` 发送，**真实 app 的 HTTPS 路径无法进入 viewer**。这不是 Vite/nginx
丢 101 Set-Cookie（HTTP app 分支与浏览器 wss 分支均已证明转发）。T3b 在
viewer 调用点按 base 协议修正（https→wss，http→ws），未修改 itwinjs-core
（无需 P0-08 登记）；详细证据见 §7.2d。

私有 MS 仓脱敏归档（路径不公开；`P1-P2-T3`）：HTTP 30/30 记录（2 条断言
在 T3b 收紧，HTTP 分支未重跑）、TLS 11 条记录（1 条 log-backed；T3b 修正
重跑 12/12）、CDP 握手属性、cookie jar 属性、MS session 日志、nginx `/ipc`
日志、app HTTPS gap 证据、截图、secret/path scan、harness 占位。**无产品
代码改动**；未 push/未部署；live 栈未触碰。临时 Vite config/nginx/cert/日志
已删除。

### 7.2d C7-B 修复后真实 HTTPS app canary（P1-P2-T3b，2026-11-27）

**缺陷与修复（最小产品改动）**：§7.2c 的 HTTPS `ws://` 缺陷修复在 viewer
调用点，不改 itwinjs-core：

- `luban-cad/packages/viewer/src/host/web-initializer.ts:134`：以
  `new URL(backendUrl)` 调上游 `buildUrlForSocket` 后，若 base 协议为
  `https:` 则 `socketUrl.protocol = "wss:"`；`http:` 保持上游 `ws:`。
  路径语义（base path + `/ipc`）由上游 builder 生成；token 仍只走
  same-origin cookie，不进 URL/console。
- 上游 `LocalhostIpcApp.buildUrlForSocket` 仍硬编码 `ws`
  （`core/frontend/src/LocalhostIpcApp.ts:87`）；该文件**未修改**——改 core
  会触发 P0-08 fork 登记/重建流程，本修复不需要。
- 单测 `packages/viewer/src/host/test/web-initializer.test.ts`：mock 上游
  `ws` 硬编码，`https://host:15443 → wss://host:15443/ipc`、
  `http://host:5401 → ws://host:5401/ipc`、base path 保留、token 不进
  URL/日志、https 下 `Secure` cookie、http 下无 `Secure`、authorizationClient。
- 测试/构建：viewer 定向 19/19、全量 167/167、eslint 0、tsc build 0；
  生产 web build 成功，产物含
  `o.protocol==="https:"&&(l.protocol="wss:")`。

**隔离环境**：compose `p1-phase2-c7b2`（fresh PG/Redis/Azurite/Maildev，
loopback 隔离端口）；Hub `p1-phase2-20261126` @ `9ef307d` fresh
`migration:bootstrap` 59/59 + verify 14 tables/16 FKs；真实 webhook-agent
baseline（read-back verified，`state=initialized`）；真实 MS 宿主进程
（同分支 @ `a8096a3`，无代码改动）；生产 `apps/web/dist` 由临时 nginx TLS
（自签）服务，`/ipc`+`/ws` 直连 MS 并设 `X-Forwarded-Proto: https`（与
`deploy/default.conf.template` 的 `/ipc` 指令同形）；`SESSION_RECONNECT_MODE=enforce`、
grace 30 s、`EXTERNAL_LEASE_MODE=off`、`MS_INSTANCE_COUNT=1` 仅在 canary
进程 env；legacy admin 数据面；默认值与 live 栈未动。

**全 app 分支 22/22（主证据）**：

- 真实 Chromium UI 登录（https 经 nginx → 隔离 Hub）→ `/documents` →
  Part Studio；`luban_cad_auth` 登录后为 Secure。
- app **自身**的 `/ipc` URL 为 `wss://localhost:16443/ipc`；无 `ws://` 请求。
- 101；`Set-Cookie: …; Path=/ipc; HttpOnly; SameSite=Strict; Secure`；
  jar `secure:true` 且值与 101 一致；upgrade 请求带 `luban_cad_auth`。
- editor 状态 `已连接`（真实 native briefcase）。
- grace 内 close/reopen：MS drain 后 reattach **同一 sessionId**，第二次 app
  握手仍为 `wss://`、101，Secure cookie 轮换并入 jar；MS 重新打开**同一
  session briefcase 文件**（内部 key 不公开）。
- 本次 nginx `ipc.log` 2×101、访问日志 0×400；console 无 `ws://`/400 错误。
  （nginx 对 WebSocket 在连接关闭时才写访问行，harness 在 browser close 后
  读日志；日志从容器内读取以避开 Docker Desktop bind-mount 可见性延迟。）

**最小 TLS 分支 12/12 独立断言**：同源空白页
`/tls-blank.html`（不加载 app，隔离其自身 handshake）中，真实 Chromium
WebSocket → `wss://localhost:16443/ipc`；101/Secure/jar/rotation 均通过；
same-session reattach 用 awaited MS log 值与 S 比较（修正 T3 的硬编码
`true`）；空白页仅产生 2 个 `/ipc` WebSocket（初始+重连）。此分支的
`luban_cad_auth` 是真实 Hub JWT 注入 cookie（transport-only，非 UI 登录）；
UI 登录证据以上面的全 app 分支为准。

**未重跑**：P2-T3 的 HTTP/Vite 30/30 分支未在 T3b 重跑；tabB 服务端
`not-draining` 与 grace lockout 精确锁文本两条断言已在归档 harness 收紧，
原始 body/console/MS 日志含对应证据。

**Owner / next action / 关闭判据（HTTPS blocker 登记）**：

- Owner（角色，不虚构人名）：**P1 Architecture/Platform/Viewer**。
- Next action：本任务 **P1-P2-T3b**——最小修复 + 单测 + 真实 HTTPS app
  canary。
- 关闭判据：真实 HTTPS app 握手 + editor 连接 + grace 内同 session
  reattach + viewer 单测。**本 run 已满足**（22/22 + 12/12 + 19/19 定向
  单测）。
- 目标：任何 HTTPS enforce 建议前关闭；但**不**等于 HTTPS enforce 可推荐：
  tracked deployment compose、生产 PKI、>24h、C5/双实例、CR-04、CR-06
  迟到帧、pending-txn 崩溃窗口仍 open。

**证据**：私有 MS 归档（路径不公开；`P1-P2-T3b`）：22/22 + 12/12 脱敏结果、
CDP 握手/cookie jar、MS session 日志、nginx 101/0×400、bootstrap/verify/seed/
baseline 证据、截图、secret/path scan 命令与输出、`SHA256SUMS`、sanitized
harness。公开侧仅本 §7.2d、§7.3/§8/§9、P1-STATUS §13 与 TEAM-BOARD
P1-P2-T3b。**未 push/未部署**；临时栈 `down -v`，证书/config/日志/cache
已删除；live 栈未触碰。

### 7.2e P1-P3-T1 tracked release-edge 模板 + CR-04/CR-06/pending-txn（2026-11-28）

**隔离环境**：compose `p1-phase3-t1`（fresh PG 17.6/Redis 7/Azurite/Maildev，
loopback）。edge 使用 **tracked** `deploy/release/nginx.conf` +
`deploy/release/nginx-tls.conf.template`，由官方 nginx `envsubst` 入口渲染；
临时自签 `localhost` 证书、临时 `RELEASE_DOMAIN`/`RELEASE_TILE_SIGNING_SECRET`，
宿主端口 18443/18480。`web` 用生产 `apps/web/dist`（临时副本仅加测试用空白页，
app 资源未改）；`bff` 为 return-404 stand-in；Hub/WA/MS 为宿主进程（Hub
`8cdeae1`、MS `26dee6e`，**无代码改动**；tracked compose 中 Hub/WA 是容器，
这里不是 tracked compose，也不是生产 PKI 证据）。`SESSION_RECONNECT_MODE=enforce`、
grace 30000 ms、`TILE_CACHE_STORAGE=azurite`、`EXTERNAL_LEASE_MODE=off`、
`MS_INSTANCE_COUNT=1` 仅在 canary 进程 env；legacy admin 数据面；默认/live 未动。

| 场景 | 实测 |
|---|---|
| Release-edge app（29 recorded pass/1 fail；27 independent + 1 informational + 1 duplicate） | 真实 Chromium HTTPS UI 登录 → `/documents` → Part Studio；app 自身 `wss://localhost:18443/ipc`（无 `ws://`）；101 + `Set-Cookie: …; Path=/ipc; HttpOnly; SameSite=Strict; Secure`；jar secure 且值一致；upgrade 带 `luban_cad_auth`；editor `已连接`（真实 native briefcase）；grace 内 close/reopen reattach **同一 sessionId**，第二次 wss/101、Secure cookie 轮换入 jar，MS 重开同一 session briefcase 文件；nginx 2×101、0×`/ipc` 4xx。归档记录含 1 个硬编码 true 的 `/rpc` informational 检查与 1 个重复 tile 负例（qualification 已记录；harness 已 patch，未重跑） |
| Release-edge storage gates | `= /azurite`、`/azurite/`、非 tile baseline、`/tiles|storage|blob` 别名 → **404**；未签名 tile → **403**；过期签名 tile → **410**；签名 tile 缺 Azurite SAS/缺 blob → **403**（到达 Azurite）；HTTP :18480 → **308** `https://localhost/`（模板无端口，非标准端口工件） |
| App tiles | `TILE_CACHE_STORAGE=azurite` 下 nginx 记录 app **24 个** `/azurite/.../tiles/...` 请求（18 initial + 6 reattach），**全部 403、0×200**（CDP 结果 JSON 捕获 18，nginx 日志为准）；editor 连接/native briefcase 已证，**tile 渲染未证**（未签名 fail-closed）。`/rpc` 无 HTTP 请求（tracked 模板无 `/rpc` location，不构成阻塞） |
| `/login` Cache-Control | **无 `Cache-Control`**（模板 `$luban_cache_control` 未覆盖无扩展名 SPA 路由；stand-in web 也不加；生产 `web-nginx.conf` SPA fallback 同样缺失）。低优先级 follow-up，非安全实质，不是 C7/代理失败；`/ipc` 101 响应带 `Cache-Control` |
| CR-04 真实 MS 重启（21/21） | 真实 Hub JWT/native rw/写租约/dirty `insertSketch`（2 sketches）；close→draining 后 force kill MS；旧 per-session 文件保留 4,194,304 bytes；SHA-256 仅 kill 后记录（pre-kill 未捕获；kill 后无再修改观察）；同 env 重启，旧 cookie → `token rejected (unknown-token); creating a new session`，**无 reattach**；新 session 下载**不同文件**，只看到已推送 baseline（1 sketch）；旧文件 OpLog 2×`insertSketch`（setup + CR-04 author）；Hub changesets 前后均 `[1,2]`（无 auto-push、无静默复用） |
| CR-06 真实双页面迟到帧（16/16） | 页面 A 空白页 raw **浏览器** WS → `/ipc`，发 in-flight `downloadBriefcase` request **1001** 后立即关闭；页面 B 带旧 cookie reattach **同一 S1**，发 request **2001**；B 只收到 `{type:3,response:2001}`，**无 1001 响应、无自有首响应前的 type-3 帧**；B 101 轮换 Secure cookie；A 首次 upgrade 无 reconnect cookie（符合预期） |
| Pending-txn（24/24） | 先写 committed dirty FeatureOp（本地 OpLog，不 push），再开 direct-edit EditTxn（`BasicManipulationCommand.transformPlacement`，direct-edit audit `success`）。文件内 body `Origin_X=0`（txn 只在内存）。open txn 证据为 audit `success` + 文件 probe，**不是内存直读**；归档 harness start/transform 检查较弱（已 patch）。**A grace 路径**：close→drain→grace finalize 前 kill；drain 的 `dropOwner` 按设计 abandon direct-edit txn；committed dirty 保留（OpLog 3）、pending transform 不在文件。**B live-socket crash**：socket 仍开时 kill；committed dirty 保留、open EditTxn **不持久**。不宣称 pending-txn 持久性 |
| Storage editor-UI 边界 | 真实 WA 在 S1 加固后生成 private baseline（`state=initialized`）；release-edge 下 editor `已连接`、native briefcase 下载/打开；tile 24×403（未签名/SAS 缺失，0×200），**tile 渲染与逐用户 tile 鉴权未证**；数据面仍 legacy admin，不证明逐用户 Hub ACL |

**未证（本次不宣称）**：tracked release compose（Hub/WA/Web/BFF 镜像与
digest）、生产 PKI、tile 签名方/渲染、>24h 绝对过期、C5/双实例、逐用户 Hub
briefcase ACL、多用户/HA/SLA、pending-txn 崩溃持久性。**默认仍 `off`；不勾
G1、不宣称 C7 完成或 enforce/HTTPS 可部署。** 本任务**无产品代码改动**；
隔离栈 `down -v`，临时证书/env/日志/cache 删除；live `tiangong-kaiwu-*` 未触碰。
私有 MS 归档（路径不公开；P1-P3-T1）含脱敏 harness/证据/SHA256SUMS 与
fixed-string secret/path scan（0 命中）；公开侧仅本 §7.2e、§7.3/§8/§9、
P1-STATUS §17、TEAM-BOARD P1-P3-T1 与 B3 §11.8 的精确范围更新。

### 7.3 未证明（不得宣称）

> 2026-11-28 P1-P3-T1 后：第 2 项真实 native 文件幂等复用/重开、第 3 项浏览器
> jar + Vite/nginx 101 转发、第 4 项 TLS Secure（经临时 nginx）、第 5 项 CR-06
> 双页面迟到帧、第 6 项 CR-04 真实 MS 重启 + native、第 8/9 项 grace
> lockout/多标签覆盖、第 10 项 app 自身 HTTPS 握手/editor/reattach、第 11 项
> pending-txn 行为已在隔离栈/真实浏览器中实测（见 §7.2b/§7.2c/§7.2d/§7.2e）；
> 第 1 项 logout→4401 已实测但撤销窗口计时未测。tracked release compose、生产
> PKI、>24h、C5/双实例、逐用户 Hub ACL、tile 签名/渲染仍按原样未证；
> pending-txn 崩溃持久性明确未证。不得因 canary 翻为 C7 完成或 HTTPS enforce
> 可部署。

1. 真实 Hub JWT 验证/撤销窗口与 4401（B1.2 证据）；logout→4401 已实测，
   但撤销探测窗口计时未测，不是本切片。
2. ~~真实 briefcase dirty 文件在 reattach 后被 `downloadBriefcase` 幂等复用并
   打开~~：C7-A 已用真实 native briefcase 证明同一 session/路径/briefcaseId；
   C7-B/T3b 浏览器路径再次观察到同一 session briefcase 文件重开（内部 key
   不公开）。仍不覆盖 CR-04 的 MS 重启后恢复。
3. ~~真实浏览器 cookie jar、Vite/nginx 对 101 `Set-Cookie` 的转发~~：C7-B
   已实测 Vite dev proxy（真实 app）与临时 TLS nginx（真实浏览器 wss）的
   101 Set-Cookie 转发/浏览器 jar；tracked deployment compose 未端到端跑。
4. ~~TLS `Secure` 分支~~：C7-B 临时 nginx TLS + `X-Forwarded-Proto: https`
   实测 101 带 `Secure`、jar `secure:true`、wss 重连/轮换；自签证书，不是
   生产 PKI/完整部署证据。
5. ~~真实双页面迟到帧/requestId e2e~~：P1-P3-T1 已用真实 Chromium 两页面/
   raw 浏览器 WS 实测（页面 A request **1001** 在关闭前 in-flight；页面 B
   reattach 同 S1 后只收到自有 **2001** 响应，无 1001、无自有首响应前的
   type-3 帧）（§7.2e）。仍不覆盖生产网络重排/多用户时延。
6. ~~真实 MS 重启 + native briefcase~~：P1-P3-T1 已实测（真实 dirty native
   session → force kill MS → 同 env 重启 → 旧 cookie `unknown-token` 新建
   session、无 reattach、不同 session 文件、旧 dirty 文件保留 OpLog、无 push、
   无静默复用）（§7.2e）。这是“token 丢失 + 文件隔离”证据，不是跨重启恢复。
7. 双实例/外部 lease（C5 BLOCKED）。
8. ~~**Grace lockout**~~：C7-B 已实测同用户双标签——第一标签关闭后 S1
   draining 保留 writable reservation；第二标签（jar 只有 S2 token）在 drain
   后 4.0 s 打开同一 Part Studio 被 `DocumentLocked`；grace 到期后成功。
   仍无多用户/生产时延测量。
9. ~~**多标签 cookie 覆盖**~~：C7-B 已实测第二个标签的 101 覆盖共享 cookie；
   MS 将旧 token 判为 `not-draining` 并新建 session；第一标签关闭后服务端仍
   持 token 但浏览器无法出示，文档锁定到 grace 后 finalize。
10. ~~**101 Set-Cookie 转发未验证**~~：Vite dev proxy 与临时 nginx 均已实测
   转发 101 Set-Cookie。**app HTTPS 路径已修复并实测**（P1-P2-T3b，§7.2d）：
   viewer 调用点按 base 协议构造 `wss://`（itwinjs-core 未改），真实 HTTPS
   UI 登录下的 app 自身握手 101/Secure/native editor/grace 同 session
   reattach 22/22；隔离最小 TLS 12/12。tracked deployment compose（web 容器
   + nginx 模板）、生产 PKI 未端到端跑；>24h、C5/双实例、CR-04、CR-06 迟到帧、
   pending-txn 崩溃窗口仍未证。任何 HTTPS enforce 建议仍不得出。
11. **dirty 事务持久性窗口（P1-P3-T1 已实测，仍未实现安全 flush）**：
    committed dirty FeatureOp 在 grace 路径与 live-socket crash 后均保留在旧
    session 文件（OpLog 可证）；**open direct-edit EditTxn 在进程死亡后不持久**
    （文件内 body placement 仍为原值）。grace drain 的 `EditCommandAdmin.dropOwner`
    按设计 abandon direct-edit 命令；committed dirty 不丢，pending txn 不保证。
    文件从不自动删除；**不宣称 pending-txn 崩溃持久性**（§7.2e）。
12. **多用户生产承诺/HA** 不宣称。
13. **tracked release compose / 生产 PKI / tile 签名**：P1-P3-T1 只证明
    **tracked release-edge 模板**（临时自签证书/域名/secret、stand-in
    web/bff、Hub/WA 宿主进程）下的 app 连接/编辑器/grace reattach；不是
    tracked release compose 端到端，也不是生产 PKI。release-edge 下 app 的
    24 个 tile 请求（18 initial + 6 reattach）全部 **403**（未签名
    fail-closed），tile 签名方未实现、**渲染未证**。另记录 `/login` SPA HTML
    无 `Cache-Control`（模板 map 未覆盖无扩展名 SPA 路由；生产
    `web-nginx.conf` SPA fallback 同样缺失）；低优先级 follow-up，不是
    C7/代理失败。

---

## 8. 回滚与发布

- **回滚方式**：`SESSION_RECONNECT_MODE=off` + 重启 MS。无数据/schema 迁移；
  token 表在内存，重启即空；draining timer unref。
- 关闭回滚时不要把“删除会话文件”当同义词：dirty 文件按既有保留策略保留。
- C5 守卫回滚：保持 `EXTERNAL_LEASE_MODE=off` + `MS_INSTANCE_COUNT=1`（默认）。
- 产物/镜像 provenance：本切片未构建/未发布；发布由 release owner 执行。
- **P0-04 owner gate：APPROVED（2026-11-26）。** Owner 已批准本 AIRR/首切片；
  代码仍默认 `off`。merge/push 仍需单独的集成授权；本批准不包含 enforce/发布授权。
  真实 Hub JWT/native briefcase 隔离 canary 已通过（2026-11-27，§7.2b）；
  真实浏览器 101 转发/浏览器 jar/grace lockout **部分闭环（Vite dev + 临时
  nginx）**（§7.2c；tracked deployment compose 未端到端跑）；T3b 已最小修复
  app HTTPS socket URL 并实测 app 自身 wss/101/Secure/native editor/grace
  reattach（§7.2d；临时 nginx + 生产 dist，非 tracked compose/生产 PKI）。
- **P1-P3-T1（2026-11-28）**：tracked release-edge 模板 + 临时自签证书/
  域名/secret、生产 dist、真实 Hub/WA/MS/native 下 app 自身 wss/101/Secure/
  native editor/grace reattach（29 recorded pass/1 fail：27 independent +
  1 informational + 1 duplicate；唯一 fail 为 `/login` Cache-Control 观察，
  低优先级）；CR-04（21/21）、CR-06（16/16）、pending-txn（24/24）。默认仍
  `off`；tracked release compose、生产 PKI、tile 签名/渲染、>24h、C5/双实例、
  逐用户 Hub ACL 仍 open；不宣称 pending-txn 持久性（§7.2e）。
- 发布门：MS 全量/定向测试 + tsc/eslint；真实栈 Hub/native/浏览器转发证据
  **部分闭环（Vite dev + 临时 nginx + tracked release-edge 模板）**，T3b/
  P1-P3-T1 已证明 app HTTPS 握手/editor/grace reattach 及 CR-04/CR-06/
  pending-txn 行为；但 **tracked release compose 未端到端跑、生产 PKI、tile
  签名/渲染、>24h、双实例（C5）、逐用户 Hub ACL 仍未闭环**；默认 `off`，
  不对外声明 C7 完成，也不建议在 tracked compose/生产 PKI 等闭环前把
  enforce 用于 HTTPS 部署。

---

## 9. 评审结论

- 复用矩阵完成：**是**
- 跨仓影响明确：**是**（MS + 公共 viewer 调用点/单测 + 公共文档；T3b 仅改
  `web-initializer.ts` 与对应单测）
- P0 例外已登记：**否/不需要**（无共享契约/schema/native、无 query token、
  无外部服务；itwinjs-core 未改，无需 P0-08 登记）
- ADR：**不需要**（无公共契约/schema/native/迁移/渲染管线；WS 内部 URL
  协议修正与 cookie 配置）
- Owner 签字：**批准（2026-11-26 owner directive「批准C7」；P0-04 owner gate closed）**
- ARB：**不需要 ADR**（见首段）；无另外的 ARB 签字记录
- 结论：**Owner approved（2026-11-26）**；首切片默认 `off`；merge/push 仍需集成授权；
  **C7-A 真实 Hub JWT/native briefcase 隔离 canary 已通过（2026-11-27，§7.2b）**；
  **C7-B 真实浏览器 Vite 分支 30/30 记录（2 条断言在 T3b 收紧、HTTP 分支未
  重跑）、临时 nginx TLS + 浏览器 wss 11 条记录（1 条 log-backed；T3b 修正
  重跑 12/12 独立）**（2026-11-27，§7.2c）；**P1-P2-T3b 已最小修复生产 web
  build 的 HTTPS `ws://` 缺陷并实测 app 自身 wss/101/Secure/native editor/
  grace 同 session reattach（22/22）**（§7.2d）；**P1-P3-T1 已用 tracked
  release-edge 模板（临时自签证书/域名/secret）补齐部署形态 app canary
  （29 recorded pass/1 fail：27 independent + 1 informational + 1 duplicate；
  `/login` Cache-Control 观察）与 CR-04（21/21）/CR-06（16/16）/
  pending-txn（24/24）**（§7.2e）；仍 open：tracked release compose 端到端、
  生产 PKI、tile 签名/渲染、>24h、双实例/C5、逐用户 Hub ACL；pending-txn
  崩溃持久性未证。不宣称 C7/C5 完成，不建议在 tracked compose/生产 PKI 等
  闭环前把 enforce 用于 HTTPS 部署
