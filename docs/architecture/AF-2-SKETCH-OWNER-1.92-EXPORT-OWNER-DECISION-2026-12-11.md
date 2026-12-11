# AF-2 Sketch Owner 1.92 导出 Owner 决策（2026-12-11）

> **状态：Owner decision record（2026-12-11）。不是 CCB/ARB 签字、不是发布/
> 产品启用、不是回填/迁移授权、不是 Gate/Stage 变化。**
>
> 依据 Owner 2026-12-11 “全部批准”与
> [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)；
> 授权把 internal 1.92 切片导出为 public 1.92 additive 契约，并在
> **同一批次**完成私有 backend 映射与隔离真栈证据。CCB-20261211-003 仍为
> Proposed / Owner-directed，正式 CCB/ARB 签字未记录。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 决策

| ID | 决策 | 说明 |
|---|---|---|
| **D-EX-1** | 导出 `HistoryRowV192`/`SketchOutputRefV1`/`HistoryPortV192`/`HistoryRowInputRefV192`/V2 读结果类型、严格 parser/validator 与必要常量；`LubanFeatureRpcInterface.interfaceVersion` 1.91.0 → **1.92.0**；1.91 类型/行为逐字不变 | additive；旧数据/旧方法不受影响；旧客户端由 R2/握手保护 |
| **D-EX-2** | sketch 输出 revision 使用**独立品牌 `SketchOutputRevision`**，不复用 feature `OutputRevision` 域 | 避免域混淆；与 AIRR D-SK-8 推荐一致 |
| **D-EX-3** | 公共错误码采用 **`history/sketch-*`** 命名空间（由 internal `history-sketch-owner/*` 改名）；最终字面量/词表仍待 CCB | 与既有 `history/...` 命名一致；未冻结 |
| **D-EX-4** | sketch 端口**无 `main`**；role 固定 `additional`；固定端口类 regions/curves/wires/points 与 kind region/curve/wire/point 配对；cardinality `{0,null}` | 首切片最小集；未来可 additive 扩展 |
| **D-EX-5** | V2 读结果使用 `history-tree-read/2` + `contractVersion` 字段；仅在含 sketch-owner 行时使用；1.91 结果形状/`history-tree-read/1` 不变 | 后端按客户端版本/R2 投影；旧客户端仍收 V1 |

## 2. 授权与边界

- **授权**：shared 导出/1.92 bump/freeze-bundle；私有 backend 映射
  （v2 `sketchId`、`SketchOutputRecord`、feature→sketch input、mixed）；
  StandaloneDb/隔离真栈 default-off 证据；shared→backend→web 同批配对。
- **不授权**：产品启用/发布、回填/迁移、读时合成 owner/stableId 映射、
  v1 草图 canonical 化、variable/多输出求值器、第二棵树/执行器。
- **同批配对**：1.92 web 必须配 1.92 backend；未重建/重启 live 栈前不得
  用新 web 对旧 1.91 backend。旧 1.91 web 不调用新面；1.92 backend 可服务
  1.91 web 旧方法（按握手矩阵）。
- **证据**：E0 tsc、E1 shared/私有单测、E3 隔离真栈（V2 sketch owner/
  ports/input、mixed、零写、授权、旧方法、1.90 client、R2 投影）；不以
  E1/E2 冒充 E3/E4。
- **回滚**：同批回退 1.92 导出/bump/freeze/私有映射；无迁移/回填；
  旧文档仍按 1.91 语义；不得只手改 hash。
- **签名**：CCB-20261211-003 保持 Proposed / Owner-directed；需要正式
  CCB/ARB 时按单人项目例外另行登记；不得把本记录当签字。

## 3. 不宣称

- 不宣称 1.92 已冻结/已签/已发布/已产品启用。
- 不宣称 sketch owner 已产品可用、旧文档可读 canonical sketch rows。
- 不宣称回填/迁移/多输出/variable canonical 行已实现。
- 不宣称 Gate/Stage/release/能力 full 变化。

---

*AF-2 Sketch Owner 1.92 导出 Owner 决策（2026-12-11）；default off/
test-only；未 commit/push/publish；Gate 不变。*
