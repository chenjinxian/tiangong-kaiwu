# C4 v1→v2 迁移服务实现证据（2026-12-09）

> 状态：**Default-off private implementation evidence；不是真实数据迁移、不是
> RPC/Web 发布、不是 ADR/CCB 批准、不是 release/Gate 证据。**
> 私有 modeling-server；未改公共契约；未 commit/push；未对真实用户文档执行迁移。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。

---

## 1. 实现

### 1.1 Classifier / report（只读）

- 顶层/逐草图分类：`mappable` / `needs-review` / `recreate-only` /
  `already-v2`；document 取最差。
- mappable 第一切片：point/line/circle/arc + coincident/ horizontal/vertical/
  parallel/perpendicular/equal/concentric/midpoint/tangent/symmetric/fixed +
  radius/diameter/angle（几何/尺寸来自 legacy solved snapshot）。
- needs-review：expression、distance/length、>2-ref coincident、binding 歧义、
  spline→bezier coverage、闭合多实体线/弧、full-sweep arc、stored region index、
  unresolved workspace。
- recreate-only：external refs/projected、Slot/slotWidth/slotMode、offset、
  mirror、unknown kinds、重复/冲突 local int、退化几何/平面、malformed params、
  paramsVersion>2、pre-M3/format-unavailable。
- 稳定 reason codes、逐 kind/逐 sketch 计数、`sourceParamsHash`
  （`legacy-params-v1:sha256:…`）、`preMigrationHash`、plannedDesignHash、
  already-v2 designHash、`reportHash` 确认 token。
- solver/display/region/downstream coverage gates 显式 false；不静默宣称可消费。

### 1.2 Commit / rollback / CLI

- apply 需 `sketchV2:true`、精确 `confirmReportHash`、canonical `migrationId`；
  仅写 mappable；其余 `skipped-not-mappable`。
- 每 sketch 一个 `EditTxn`，经既有 M3/NamingService writer；stale-base preflight；
  逐 sketch 失败保留已提交并报告 `appliedSketchIds`。
- 幂等：migrationId+sourceParamsHash；精确重试 no-op；用户编辑后拒绝重迁移。
- read-back 校验 v2 row/designHash/migration evidence/source hash/legacy params
  字节不变；不写 SketchOutput/Region/receipt；不自动 merge shared vertex；
  保留 sketch element id。
- rollback manifest、`--plan/--apply/--verify/--rollback` CLI、apply 前备份、
  失败自动恢复、拒绝 schema 升降级。

## 2. 验证

- C4 targeted：**18/18 PASS**（14 API + 4 CLI）。
- 私有全量（同工作树）：**4439 passed + 1 expected fail + 24 skipped，0 failed**；
  tsc PASS；changed-file ESLint PASS（repo-wide ESLint 仍有无关既存错误）。
- 仅 synthetic StandaloneDb fixtures；**未跑** true-stack/RPC/Web/solver/output/
  Region 生产路径/真实数据。

## 3. 仍阻塞 / 不宣称

- 未执行任何真实/用户文档迁移；needs-review/recreate-only 保持 legacy 只读。
- 1.0.4/1.0.5 之外旧格式仍需既有 `migrate-lubancad` schema 路径。
- Owner/ARB 开放项仍作为 classifier gates：expression、distance/length、
  spline/bezier、shared-vertex policy、relation、external refs、downstream
  region reselect。
- 公开 C4 report/commands 需要 CCB/版本列车/ADR；本切片无公共 DTO 变更。
- **不宣称 C4 完成、v1 已退役、迁移已执行或 release。**
