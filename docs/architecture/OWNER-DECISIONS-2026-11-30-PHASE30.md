# Owner 决策记录 — Phase 30（B3/C5/Release/DR，2026-11-30）

> 状态：**owner 方向性决策记录；不是 ARB 签字、不是 release/存储/DR/HA 完成
> 证据、不改变 Gate。** 决策来源：owner session（AskUserQuestion，2026-11-30）。
> 本记录只把已选方向、边界、前置与阻塞落纸，不执行生产切换、不发布。
>
> **2026-11-30 后续 owner 说明**：当前不部署云服务器、不对外发布；
> D30-1..D30-4 保留为方向记录，执行推迟。当前只做“整体架构支持”的本地
> 可验证改造（见 [P1-STATUS §48](./P1-STATUS-2026-11-25.md)）。

## 0. 决策摘要

| ID | 决策 | owner 选择 | 立即执行边界 |
|---|---|---|---|
| D30-1 Release | 工业 RC 准备与 G-R9 | **批准准备**（指派/授权 Release Owner、冻结三仓提交、重建工业 RC dry-run）；未授权发布 | 可做冻结候选/manifest/SBOM/签名/attestation 准备与 dry-run；最终 push/publish 需 Release Owner 明确批准 |
| D30-2 B3 storage | 生产对象存储与 tile/ACL | **采用生产门槛**：托管对象存储 + 私有端点 + 短时凭证、fail-closed 拒 Azurite/known key、tile 签名与逐用户 ACL（或书面例外） | 先做只读准备/设计/清单；生产账号、KMS/PKI、切 live 未批准 |
| D30-3 C5 | 外部 lease 与 HA | **批准 ADR-G1-C5 方向**：独立 HA Postgres lease DB，仅双实例单写者 lease/fencing，**不等同 HA** | ADR/ARB 签字与私有实现另立；默认 off/单实例不变 |
| D30-4 DR | 生产灾备门槛与演练 | **采用 RPO≤5m / RTO≤1h、3 样例（≥1 个 ≥100 changesets）、clean integrity、HITL 见证**；授权一次隔离生产级演练 | provider/PITR/对象版本化/凭证/HITL 未就绪前不得执行生产级恢复；Phase A 仍不是生产证据 |

## 1. Release（D30-1）

- 决策：批准进入工业 RC 准备；Release Owner 必须被明确指派并按 tag 承担
  构建/测试/安全/运维签字与职责分离。候选冻结应为 public/backend/hub 的
  对齐提交；任何重建回到 G-R2。
- 立即可以做的：冻结候选清单、准备 manifest 输入、SBOM/签名/attestation
  方案、G-R1..G-R8 dry-run 脚本/检查表；不得把 `backend-20261129b` 预览
  当 RC，不得复用旧证据。
- 阻塞：Release Owner 的具体责任人/审批渠道；G-R9 指派记录；registry/
  签名/KMS/OIDC 凭据；P29 脱敏证据/harness 已按 owner 授权提交到 backend
  审查分支 `p1-phase29-svctoken-20261130`（`f0404b8`，未 merge）；是否纳入
  冻结候选由 Release Owner 决定。未完成前 **release 仍 blocked，G-R1..R9
  无退出，RC 不可执行**。

## 2. B3 storage（D30-2）

- 决策：生产采用托管对象存储 + 私有端点 + 版本化/SSE-KMS/DR 对齐 +
  短时凭证；生产 fail-closed 拒绝 Azurite/well-known key；release-edge
  tile 需签名/网关与逐用户 briefcase ACL，或 owner/ARB 书面例外。
- 立即可以做的：对象清单/生命周期/迁移 dry-run、tile 签名 AIRR/CCB
  准备、B3.1g 负例矩阵复核；不得做生产迁移/切换。
- 阻塞：ADR-G0-17/存储/tile AIRR 的 ARB 签字；云账号/区域/数据驻留、
  KMS/PKI、私有 DNS/端点、生产 public-access 证明；逐用户 Hub ACL
  （MS 数据面仍 legacy）；release/live edge 与 tile 渲染。
- 不宣称：storage 仍 **partial**；4 个 unproven 格未关闭；tile
  `24×403/0×200` 与 SAS replay/foreign-iModel/WA service-scope 仍未证。

## 3. C5 external lease（D30-3）

- 决策：批准 ADR-G1-C5 方向与独立 HA Postgres lease DB；仅解决双实例
  **不双写**（lease/TTL/epoch/fencing/写推送屏障），不是 HA、不是
  session router、不是跨区域或多写者。
- 立即可以做的：ADR/ARB 评审签字、独立 lease DB 拓扑/最小权限角色/
  迁移预检设计；默认 `EXTERNAL_LEASE_MODE=off`、`MS_INSTANCE_COUNT=1`
  不变。
- 阻塞：ARB 签字、P0-04 gate/私有 MS 实现、独立 lease Postgres 实例、
  LS-01..07 夹具、审计 sink 决策（结构化日志 v1 + 例外，或先扩 B7）、
  C7 dirty reattach 边界；未完成前 C5/LS-01..07 仍 BLOCKED。
- 不宣称：多实例安全、HA、SLA、跨区域或 C5 完成。

## 4. DR（D30-4）

- 决策：采用 ADR-G0-14 门槛：RPO≤5m、RTO≤1h；3 个样例文档且至少 1 个
  ≥100 changesets；DB+对象存储成套恢复；clean integrity；HITL 见证与
  私密证据。授权一次隔离生产级演练，不触碰 live 用户数据。
- 立即可以做的：修复 integrity seed/harness、演练计划/报告 schema、
  provider/PITR/对象版本化 runbook 适配；Phase A 单次 roundtrip 保留为
  非生产证据。
- 阻塞：云 provider/账号/区域/KMS、Postgres PITR/WAL 归档、对象版本化/
  对象锁/CRR、生产级隔离目标与凭证、HITL/隐私审批、C5 lease DB 与队列
  纳入同一恢复顺序。
- 不宣称：`productionDisasterRecoveryProven=false` 不变；RPO/RTO 未达标；
  G1 #12 未勾。

## 5. 顺序与不宣称

1. Release Owner/G-R9 记录 + 冻结候选 → REL 工具链 → G-R2..G-R8 dry-run；
2. B3/C5/DR 的 ADR/ARB 签字与外部凭证先行，未签不实现/不切 live；
3. 任何生产默认变更必须 owner/ARB 签字、记录回滚、保留证据；未执行项
   不得写成通过。

**Gate 不变：G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始。** 本记录不生成
release-manifest/SBOM/签名/attestation，不切换对象存储，不启动 C5 实现，
不执行生产 DR；这些仍需后续明确授权与外部输入。
