# @luban-cad/shared

玄镜CAD 的**唯一跨仓契约包**。前后端、私有 modeling-server、Hub 与 AI 工具共享同一套 RPC/DTO、身份/参数/草图/历史类型与严格 parser；本包不做运行时求值，也不包含私有平台实现。

## 做什么

- **RPC/FeatureOp 契约**：FeatureOp 信封、op schema、错误码、版本常量。
- **领域 DTO**：身份/引用、参数与单位、草图 IR、Query/Selection、特征 manifest/ports、历史/树读取。
- **严格校验**：parser/validator、生成类型、契约 bundle/freeze 输入。
- **版本与配对**：`interfaceVersion`、兼容规则、双端发布依据。

## 不做什么

- 不执行特征/几何/求解；不访问 iModel、Hub、network 或文件系统。
- 不导出第二套 canonical row/port/identity；不把内部写侧信封默认产品化。
- 不承载 UI 组件、产品业务状态或私有后端代码。

## 构建与消费

```bash
cd luban-cad
corepack pnpm@10 --filter @luban-cad/shared run build
```

- 消费者：`apps/web`、`packages/viewer`、私有 `modeling-server`（跨项目 `link:` 消费 `dist/`）。
- 契约变更：先改 AIRR/ADR 与接口冻结矩阵；bump `interfaceVersion`；shared → backend → web 同批验证与发布。
- 构建产物 `dist/` 是消费入口；不要在消费方手改或复制 DTO。

## 文档

- [平台开发规则](../../../CLAUDE.md)
- [接口冻结矩阵](../../../docs/architecture/INTERFACE-FREEZE-MATRIX.md)
- [规范来源](../../../docs/architecture/CANONICAL-SOURCES.md)
- [团队派工](../../../docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)
