# Stage 1 Owner consolidated signoff（2026-12-02）

> 签字人：**chenjinxian（Owner）**
> 性质：Owner 对 Stage 1 入口签字责任、以及当前本地/LAN 政策选项的**合并签字记录**。
> 本文不把 Owner 的合并签字伪装成独立 ARB/Security/Legal/Release 意见；它明确记录
> 由 Owner 个人承担这些责任和残余风险。工程关闭项 E1–E8 不由本签字自动完成。
> 签字时工程冻结点：public `3a4baaade2`、private `df86ff3`；无 release/tag/publish。

## 1. 签字范围与前提

1. Owner 确认：Stage 1 目标环境仍为 **本地 + 局域网**，Phase 1 单写者/多只读（D26）。
2. Owner 确认：由 chenjinxian 个人承担 S1–S10 的签字责任；包括在项目管理层面
   自任 ARB/config owner/Security/Release 的审批责任。
3. **N7/GPL 不产生独立 Legal 意见**：Owner 在此记录内部使用/不分发的事实判断和
   风险接受；若未来向第三方或局域网外交付，必须重新取得 Legal 结论。
4. 本签字不改变 **G0 NO-GO / G1 0/15 / G2 未冻结 / G3 未开始**，也不宣告 Stage 1
   已启动。Stage 1 入口仍需 E1–E8 工程证据在冻结点重跑并绑定 commit。

## 2. 合并签字决定

| 项 | Owner 决定 | 记录 |
|---|---|---|
| S1 Schema/BIS | 批准 **1.0.2 方向**；保留独立 `LubanConfig` 1.0.0；采用显式持久 `stableId`（可先以 FederationGuid 作为稳定键，P1 增列并回填）；`LubanDocumentVersion`/容器/索引与 freeze 时点按 ADR-G2-12 评审后冻结 | Owner 承担 ARB 审批责任；`stableId` 迁移、旧 fixture、回滚必须完成后方可声称冻结 |
| S2 Config | 批准方案 A、config-scoped cache、epoch + 全量失效、结构参数限制、有 overlay 即 direct-edit/editor/IPC 拒绝；config 写 lease/ACL/rebuild 在暴露 config RPC/UI 前必须补齐 | 当前实现为 gate-only；不以本签字替代未完成的配置写编排 |
| S3 Cursor/Final | 批准会话级、无持久化、无 RPC 冻结、无几何回滚的语义 | 与 D25 一致 |
| S4 N9 | 批准 N9-01..04 方向；**R4/R13/R14/R15 不豁免、不延后**，必须按严格口径结构闭合 | 本签字不宣告 N9 关闭；R4/R13/R14/R15 仍为工程阻断项 |
| S5 N10 | 批准 D27 本地阈值；批准服务端 allowlist 作为本地/LAN 身份源；由 Owner 维护映射、轮换与审计；生产 Hub tenant claim 转未来发布 | 不宣称生产租户身份/多租户 SLO |
| S6 N8 | 接受本地/LAN“进程 containment”范围及已登记残余；生产 cgroup/seccomp/LSM/K8s 证明按 D26 后置 | Security 审批责任由 Owner 合并承担；残余清单仍须随证据保留 |
| S7 N7/GPL | 记录为**仅内部使用、不对外分发**；`slvs.node` 保持 stop-ship/隔离，不进入可分发包；不产生独立 Legal 意见 | 若分发事实变化，重新评审 |
| S8 Stage 1 入口 | Owner 接受 D26 范围、D27 残余、3 个本地/LAN UNKNOWN、在线备份 best-effort、受控证据 store；在 E1–E8 关闭后签入口 | 入口签字不得早于最终冻结点复核 |
| S9 S6 残余 | 接受 `DOC_VERSION_MISMATCH` inbound 的 R13 本地版本预检边界（真实栈 fixture 待补）与 #33/#34 未来处置，但要求保留在登记册；若要求完全结构闭合，则不得宣告 34 入口全闭 | 与严格口径一致 |
| S10 UNKNOWN/备份 | 接受第二物理机、checkpoint REST download、deny audit 3 个 UNKNOWN；接受在线备份 best-effort | D27 已记录；仍须在入口证据中保留 |

## 3. 签字

```text
/s/ chenjinxian (Owner)
Date: 2026-12-02
Scope: S1–S10 consolidated owner signoff, local/LAN Stage 1 preparation
```

## 4. 不宣称

- 不宣称独立 ARB/Security/Legal/Release 审查已发生；这些责任由 Owner 合并承担。
- 不宣称 E1–E8 工程项已完成；隔离真实 Hub config e2e 64/64、config 写编排、
  stableId P0/tree DTO、N9 R4/R13/R14/R15 产品面已提供；显式 1.0.3 stableId、
  core raw API/cross-process 协调、R13 client-declared protocol、PartStudioMigration stableId 合成 等仍需关闭。
- 不宣称 N9/N10/N7/schema 已关闭，不宣称 Stage 1 已启动或可发布。
