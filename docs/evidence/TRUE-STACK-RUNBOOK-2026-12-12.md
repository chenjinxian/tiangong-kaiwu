# 真栈执行手册（隔离栈 / E2-E3，2026-12-12）

> **状态：Proposed 执行手册；不是执行结果、不是证据、不是 PASS 声明。**
>
> 本手册只规定**将来**经授权的 E2/E3 真栈执行应如何准备、隔离、取证、
> 失败处理与清理。**本次 S0 有限子集未执行本手册中的任何启动/测试步骤**；
> 未启动 Docker、未起真栈、未跑测试/构建/发布。手册中的命令是流程模板，
> 不代表已运行或已验证。
>
> 依据：`docs/DEVELOPMENT-RULES.md`、`docs/PORTS.md`、根 `CLAUDE.md` 的起栈/验收流程；
> `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md`。

---

## 1. 适用范围与禁止事项

**适用**：E2（隔离真栈：真实 Hub/iModel/IPC/native/服务）与 E3（Playwright
真实 UI 全链）。E1 StandaloneDb、E0 单测不适用本手册，也不能替代 E2/E3。

**禁止**：

- 用主栈 `tiangong-kaiwu` 或其数据卷、user、briefcase 做 E2/E3；
- 用 jsdom/单测/mock/StandaloneDb 冒充 E2/E3；
- 用 mock native/Hub 证明 native/Hub 能力；
- 静默跳过红测试、重跑直到绿、放宽断言；
- 在公共仓写私有源码路径/native 构建证据/密钥/客户数据；
- 翻转任何 default off、发布、宣称能力 `supported`/`full` 或 Gate 变化。

---

## 2. 开工前置（全部满足才可执行）

### 2.1 授权/治理

- [ ] Owner 明确授权在 G0 NO-GO/G1 0/15/G2 未冻结/Stage 1 未启动时执行
      该 E2/E3 子集（或该子集已被正式归入 G1/G2 工作）。
- [ ] 对应 AIRR/ADR 已按 P0-04 批准；evaluator/特征/草图/SolverCore/native
      任务的前置已闭合（见开工就绪评审 §11）。
- [ ] Q-001 测试策略与 Q-006 证据登记规则已批准/登记；Q-005/Q-007 的编排
      资源已排期。
- [ ] E2/E3 由 Q1 或独立 runner 执行、QA 签收；实现 Owner 不自证。

### 2.2 输入冻结（先记录，后执行）

- [ ] 公共仓 commit SHA（完整 40 位）与 `worktreeDirty`；E2/E3 证据要求
      相关源码 dirty=false（文档 dirty 单独标注）。
- [ ] `contract-bundle.json` SHA-256 + bundle `source.commit`/`source.dirty` +
      RPC `interfaceVersion`；contract/modeling/rpc-validator freeze 的
      SHA-256；适用的 checker 结果（CI 模式）。
- [ ] backend/MS 产物：tag/commit/digest/provenance；artifact-mode 冒烟
      结论；**不得用旧产物冒充新契约**。
- [ ] native addon：SHA-256 + `interfaceVersion/opCount` + 握手模式；
     缺失/漂移时 fail-closed，不进入 E2。
- [ ] 前端构建：shared → editor → viewer → web 顺序完成；viewer `dist`
      与 editor 导出一致；web 构建产物可追溯。
- [ ] 镜像：Hub/webhook-agent/web/nginx/BFF 的 image digest（适用的）；
      不使用 `latest` 漂移镜像。
- [ ] 数据：空库/固定 seed/fixture；无生产数据；无用户数据。

### 2.3 环境与端口

- [ ] Docker daemon 可用；Compose v2；Node/Corepack pnpm 可用。
- [ ] 独立 `.env`（`--env-file`）与独立 compose project；端口按
      `docs/PORTS.md` 登记/隔离，不占用主栈端口。
- [ ] 隔离 Azurite endpoint 显式设置 `E2E_AZURITE_ENDPOINT`（非默认
      `127.0.0.1:10500` 时必须显式；否则 e2e fail-closed）。
- [ ] MS/Hub/WA/Web 的 base URL 与 CORS/代理显式配对；不得用主栈的连接串。
- [ ] 浏览器/Playwright 版本固定；`workers=1`、`retries=0`、
      `fullyParallel=false`（`luban-cad/apps/web/playwright.config.ts`
      当前已是 workers=1/retries=0/fullyParallel=false；仍须在证据中记录）。

---

## 3. 隔离栈设计

### 3.1 命名与隔离单元

| 项 | 规则 |
|---|---|
| compose project | 每个任务独立，如 `s0-<task>-<YYYYMMDDHHmm>`；**不得**使用顶层 `name: tiangong-kaiwu` 主栈 |
| compose 文件 | 根 `docker-compose.yml`（部署权威）；用 `-p <project>` 覆盖 project name |
| env | 独立 `--env-file <isolated.env>`；不复用主 `.env` |
| 端口 | 独立宿主端口；按 `docs/PORTS.md` 的 53xx/54xx 段分配/登记；不得与主栈 5300/5301/5400/5401/5402/**5403（BFF）**/10500-10502 冲突 |
| 卷 | project-scoped 独立卷；不得挂主栈卷/宿主 `dist` |
| 网络/Azurite | 独立 stack 网络；显式 `E2E_AZURITE_ENDPOINT`；不得回落 live Azurite |
| 数据 | 固定 seed、独立 Hub DB/对象存储；不共享 user/briefcase |
| MS | 宿主进程（:5401 默认；隔离时用独立端口）；产物模式；不与主栈 MS 共用 briefcase/cache |
| 浏览器 | workers=1；每个 worker 不共享用户/briefcase |

> 主栈 `docker-compose.yml` 顶层为 `name: tiangong-kaiwu`；隔离必须用
> `docker compose -p <project>`（及独立 `--env-file`）覆盖，避免卷/网络/容器
> 与主栈合并。**本手册未执行该命令。**

### 3.2 端口参考（来自 `docs/PORTS.md`，不是运行结果）

| 服务 | 主栈宿主端口 | 隔离要求 |
|---|---|---|
| Web dev | 5300 | 独立端口；base URL 显式 |
| Nginx 单入口 | 5301 | 独立端口 |
| Hub | 5400（仅回环） | 独立端口/独立 DB |
| modeling-server | 5401 | 独立端口；独立 briefcase/cache |
| webhook-agent | 5402（仅回环） | 独立端口/独立队列 |
| BFF（luban-bff） | 5403（不发布） | 独立端口/独立 upstream；不得与主栈 BFF 共用 |
| Azurite Blob/Queue/Table | 10500/10501/10502（仅回环） | 独立端口；`E2E_AZURITE_ENDPOINT` 显式 |

---

## 4. 执行流程（授权后）

> 以下命令为**模板**；实际参数/端口/路径以隔离登记与 Owner 批准为准。
> 本次未执行。

### 4.1 记录前置快照

```text
# 只读记录（在公共仓）
git rev-parse HEAD
git status --porcelain
sha256sum docs/contracts/contract-bundle.json \
  docs/architecture/contract-freeze.json \
  docs/architecture/modeling-contract-freeze.json \
  docs/architecture/rpc-validator-freeze.json
# 产物/镜像/加载体 digest 由对应 owner 在受控区记录
```

将上述值填入证据记录模板的 `commitSha`/`bundleHash`/`freezeHashes`/
`interfaceVersion`/`nativeAddonDigest`/`environment` 字段。

### 4.2 构建（按顺序，只在授权构建时）

```text
corepack pnpm@10 install
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @itwin/editor-common --filter @itwin/editor-backend --filter @itwin/editor-frontend run build
corepack pnpm@10 --filter @luban-cad/viewer run build
```

> 构建顺序 `shared → editor → viewer → web`；任何 editor/viewer 导出变化后
> 必须重建 viewer `dist`。artifact-mode 冒烟按 P-12/发布规则执行。

### 4.3 起隔离栈（未执行）

```text
powershell -File scripts/generate-env.ps1        # 仅为隔离 env 生成/核对；按需
powershell -File scripts/fetch-backend.ps1       # 产物拉取（固定 tag/版本）
docker compose --env-file <isolated.env> -p <isolated-project> up -d
powershell -File scripts/start-ms-host.ps1 -Detach   # 隔离端口/env；产物模式
```

### 4.4 健康检查（未执行）

```text
# 按隔离端口执行；不得访问主栈
GET http://127.0.0.1:<hub-port>/health
GET http://127.0.0.1:<ms-port>/health
GET http://127.0.0.1:<wa-port>/health
GET http://127.0.0.1:<web-port>/
```

健康检查只证明进程可达，不证明特征/几何/native 能力；E2/E3 仍以场景
断言与日志/trace 为准。

### 4.5 Seed/登录（未执行）

- 使用固定 seed 用户/邮箱/密码；通过隔离 Maildev（或等价）完成确认邮件/
  激活；不得复用主栈用户。
- 只创建本任务所需文档/Part Studio；记录 `seed`、`user`、`briefcase`。
- 不共享 user/briefcase；不触碰生产/主栈数据。

### 4.6 执行 E2/E3（未执行）

```text
# E2：按任务指定命令/spec；示例
E2E_HUB_URL=http://127.0.0.1:<hub-port> \
E2E_MS_URL=http://127.0.0.1:<ms-port> \
E2E_WA_URL=http://127.0.0.1:<wa-port> \
PLAYWRIGHT_BASE_URL=http://127.0.0.1:<web-port> \
E2E_AZURITE_ENDPOINT=127.0.0.1:<azurite-port> \
corepack pnpm@10 exec playwright test <spec> --workers=1 --retries=0
```

> 上述为 POSIX 形式示例；Windows PowerShell 下用 `$env:VAR = "..."`、隔离
> `.env` 或脚本设置，不要直接照抄行内前缀。
>
- 只跑本任务已批准的 spec；不跑全量掩盖红测试。
- 失败/跳过/阻塞立即登记；不得改断言/重跑至绿。
- 记录日志、截图、trace、网络请求、事务/读写计数（场景要求时）。
- 读面零写场景必须记录事务/rebuild/revision 计数；失败零写场景必须记录
  无半成品/无部分持久化。

### 4.7 证据采集映射

| 模板字段 | 采集来源 |
|---|---|
| `commitSha`/`worktreeDirty` | `git rev-parse HEAD`/`git status --porcelain` |
| `bundleHash`/`freezeHashes`/`interfaceVersion` | 只读 hash + 冻结清单字段 |
| `nativeAddonDigest` | native owner 的受控 digest + 握手结果（native 相关时） |
| `environment` | OS/arch/Node/browser/image digest |
| `composeProject`/`ports`/`volumes`/`seed` | 隔离 `.env`/compose ps/卷/seed 记录 |
| `commands`/`testIds`/`redTestIds` | 执行命令与 Playwright 报告/JUnit/HTML |
| `logs`/`screenshots`/`trace` | MS/Hub/WA/web 日志、Playwright trace、截图 |
| `result`/`timestamp` | 执行结束时间与 PASS/FAIL/BLOCKED（不得预填） |
| `runner`/`signer` | 独立 runner 与 QA 签收 |

公共仓只保存脱敏/类别级路径；原始日志/trace/截图放私有受控区并在
`privateEvidenceRef` 引用。

---

## 5. 失败处理

1. **立即停止**本任务后续步骤，保留现场（容器/卷/日志/trace/截图）。
2. 记录 `result=FAIL` 或 `BLOCKED`，附 `redTestIds`、错误码、复现步骤、
   时间窗、环境。
3. 不得用 skip/改断言/重跑至绿；修复后以**新 evidenceId** 重跑。
4. 不得删除失败日志；不得覆盖旧记录。
5. 数据/契约破坏：关闭相关 flag/入口，丢弃隔离卷；不迁移/不回填；不触碰
   主栈/生产数据。
6. 产物不匹配：重新配对构建；不发布。

---

## 6. 清理

```text
# 模板，未执行；顺序按实际
powershell -File scripts/stop-ms-host.ps1
docker compose --env-file <isolated.env> -p <isolated-project> down -v --remove-orphans
# 确认隔离卷/网络/容器已删除；保留证据目录与脱敏日志
```

- 只清理 `<isolated-project>`；**不得**对主栈 `tiangong-kaiwu` 执行
  `down -v`。
- 确认无残留宿主端口/进程/卷/临时 `.env`。
- 证据保留按 Q-006/保留策略；原始文件在受控区。
- 清理完成后记录 `cleanup` 时间/结果；不宣称清理等于验收。

---

## 7. 退出条件

- 所有场景的 `evidenceId` 已登记并可复核；
- E2/E3 由独立 runner 执行、QA 签收；
- 红测试/阻塞显式；无伪造/无静默跳过；
- 隔离栈已清理，主栈未受影响；
- 无 default/Gate/Release/能力账本变化；不宣称 `supported`/`full`。

---

## 8. 不宣称

- 本手册未执行；不提供任何 E2/E3 结果、PASS 或能力结论。
- 不宣称 Docker/真栈/测试/构建已运行或通过。
- 不宣称任何接口已冻结、任何版本已发布、任何 Gate/Stage 变化。
- 不改变产品默认；未修改产品代码；未 commit/push。
