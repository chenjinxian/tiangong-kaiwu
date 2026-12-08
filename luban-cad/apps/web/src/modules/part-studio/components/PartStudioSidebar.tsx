/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * PartStudioSidebar（M3 Task 3 壳；T5 交接待定树数据；T6 接管编辑路由；
 * M4-T6 真数据源接线）：编辑器左栏（对齐 os-11）——窄图标条（工具类别占位
 * 槽：特征/零件/装配体/导入；T4 ribbon 接管类别联动，壳期本地选中态）+
 * 双段树面板（T5 起整树交 FeatureTree：筛选框 + 特征/零件双段 + 行右键 +
 * 树↔画布联动；段头收起/活动段写 store 等行为随组件迁移，T3 结构断言的
 * testid/可访问名不变式由 FeatureTree 保留）。
 *
 * M4-T6：特征段数据源 = Session useFeatureSystem.tree 直通（entries/loading/
 * error/onRetry 透传 FeatureTree，六态完备）；connection 下传供零件段 iModel
 * 物理元素查询；树上「编辑…」路由接 FeatureDialog——onEdit 写 store.dialog
 * （画布内联非模态面板宿主在 PartStudioCanvas，edit 模式 featureId 即宿主
 * 重挂 key）；零件段节点缺省 type 空串。
 *
 * B6 M-A5 T2：树变异接线——applyOp（Session useFeatureSystem 直通）承载真
 * 删除/抑制 op（特征删除带 targetBodyId、抑制带 suppressed），成功/失败经
 * IModelApp.notifications toast（与保存/推送错误面同管道）；canEdit 总门在
 * 此处防御性拒收（FeatureTree 另持同一门做菜单禁用）。树不乐观改——refresh
 * 由 applyOp 内部 onCommitted 触发。
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
} from '@itwin/core-frontend';
import type { BriefcaseConnection, ScreenViewport } from '@itwin/core-frontend';
import { LubanFeatureRpcInterface } from '@luban-cad/shared';
import type {
  BodyInfo,
  FeatureOp,
  FeatureOpResult,
  FeatureTreeEntry,
  RenameResult,
  SketchConstraintDto,
  SketchDto,
  SketchEntityDto,
  VariableDto,
} from '@luban-cad/shared';
import { FeatureTree } from '../tree/FeatureTree.js';
import { OnshapeIcon } from '../icons/onshape-icons.js';
import { copySketchById, pasteSketchClipboard } from '../internal/sketch-clipboard.js';
import {
  formatRpcV2Issue,
  readFeatureTreeEntryIdentity,
  readSketchIdentity,
  readSketchOrThrow,
} from '../internal/rpc-v2-readsurface.js';
import {
  pasteSketchTargetGate,
  pasteSketchTargetGateIssue,
} from '../internal/sketch-paste-target.js';
import { isFeatureNode, isSketchNode, type TreeNode } from '../tree/TreeRow.js';
import {
  removeVariable, variableWriteBlockI18nKey, variableWriteBlockReason,
} from '../internal/variables.js';
import type { FeatureNode } from '../types.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import type { DocumentMode } from '@modules/documents';

export interface PartStudioSidebarProps {
  /** 特征段原始条目（Session useFeatureSystem.tree 直通；缺省空集）。 */
  entries?: readonly FeatureTreeEntry[];
  /** Onshape live：新建草图对话框打开时的待确认「草图 N」树行。 */
  pendingSketchName?: string;
  /** 特征段加载中（useFeatureSystem.loading 透传）。 */
  loading?: boolean;
  /** 特征段加载失败文案（useFeatureSystem.error 透传）。 */
  error?: string;
  /** 特征段错误重试（useFeatureSystem.refresh 直通）。 */
  onRetry?: () => void;
  /** 连接（legacy 零件段物理元素查询数据源；body 读面不可用时回退）。 */
  connection?: BriefcaseConnection;
  /** W1.5b：Part Studio scope（逐 body 质量属性读面）。 */
  partStudioId?: string;
  /** B6 M-A3.2a：body 读面（仅连接成功读过 getBodies 时下传；undefined=legacy 回退）。 */
  bodies?: readonly BodyInfo[];
  /**
   * 2026-11-13：consumed（active=false）body 键集——视口 neverDrawn 隐藏源。
   * 必须来自**未过滤** getBodies（bodies prop 是 displayBodies 已滤 consumed）。
   */
  consumedBodyKeys?: readonly string[];
  /** body 读面加载中（零件段骨架）。 */
  bodiesLoading?: boolean;
  /** body 读面失败（初次失败可见错误+重试；已加载后刷新失败就地错误条）。 */
  bodiesError?: string;
  /** 视口（I3：consumed 隐藏 effect 依赖真 viewport，晚到/重建须重跑）。 */
  viewport?: ScreenViewport;
  /**
   * B6 M-A5 T2：特征 op 提交面（Session useFeatureSystem.applyOp 直通）——
   * 树删除/抑制的真 op 通道（成功失败 toast 归本组件；不乐观改树，刷新由
   * applyOp 内部 onCommitted 触发）。缺省=未接线（console.warn 兜底）。
   */
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>;
  /**
   * B6 M-A5 T2：编辑面总门（canEdit 单点合流）。false 时本组件 handlers 防御性
   * 拒收（不发 applyOp）；FeatureTree 侧另以同一门禁用删除/抑制菜单项。
   * 缺省 true（测试/壳期语义；生产宿主恒显式传参）。
   */
  canEdit?: boolean;
  /**
   * v1.70（Onshape 树内联重命名）：特征/零件显示名写 RPC（useFeatureSystem 直通）。
   * 缺省=未接线（菜单仍可进内联编辑，提交经 Error toast 诚实拒收，不静默）。
   */
  renameFeature?: (featureId: string, name: string) => Promise<RenameResult>;
  renameBody?: (bodyId: string, name: string) => Promise<RenameResult>;
  /** 2026-11-13：逐 body 透明度会话态（0..1；零件菜单「使之透明…」）。 */
  bodyTransparency?: Readonly<Record<string, number>>;
  onBodyTransparencyChange?: (bodyKey: string, transparency: number) => void;
  /** 2026-11-13：零件「隔离…」会话动作（宿主维护退出态与恢复）。 */
  onIsolatePart?: (node: TreeNode) => void;
  /** ADR-0020 S3b：变量表（usePartStudioVariables 直通）+ 树内编辑入口。 */
  variables?: readonly VariableDto[];
  variablesLoading?: boolean;
  variablesError?: string;
  onEditVariable?: (variableId: string) => void;
  /** 变量写提交后 await 刷新（读取新表后再允许下一次删写，P2-5）。 */
  onRefreshVariables?: () => Promise<void>;
  /** 当前 scope 变量表已成功落位且无错误（S3b P2-1 写门）。 */
  variablesReady?: boolean;
  /** 是否有可读的 scope（false=未连接/PS 未就绪）。 */
  variablesScopeActive?: boolean;
  /**
   * W44 S13：树级「粘贴到草图中」的目标草图**新鲜读面**（缺省=按
   * `connection.key`+`partStudioId` 直连 `LubanFeatureRpcInterface.getSketch`）。
   * 不得改用树 `entries.params`：树快照可能落后于后端（另一标签页/外部编辑/
   * 刷新失败），wholesale `updateSketch` 用旧快照会静默回退已提交编辑。
   */
  readSketch?: (sketchId: string) => Promise<SketchDto | undefined>;
  /**
   * W44 S13：文档模式（A 文档恒省略手工 `?model=` scope）——与
   * `useFeatureSystem`/`useSketchSystem` 同口径；缺省按 B/legacy 传 partStudioId。
   */
  scopeMode?: DocumentMode;
}

/**
 * W44 S13：树粘贴新鲜读面的 `getSketch` scope 参数。A 文档（`?model=` 手工覆盖）
 * 恒省略 scope，与 `useSketchSystem.refresh` / `useFeatureSystem` 的读面一致。
 */
export function sketchReadScopeArgs(
  scopeMode: DocumentMode | undefined,
  partStudioId: string | undefined,
): [] | [string] {
  return scopeMode === 'A' || partStudioId === undefined ? [] : [partStudioId];
}

export function PartStudioSidebar({
  entries,
  pendingSketchName,
  loading,
  error,
  onRetry,
  connection,
  partStudioId,
  bodies,
  consumedBodyKeys,
  bodiesLoading,
  bodiesError,
  viewport,
  applyOp,
  readSketch,
  scopeMode,
  canEdit = true,
  renameFeature,
  renameBody,
  bodyTransparency,
  onBodyTransparencyChange,
  onIsolatePart,
  variables,
  variablesLoading,
  variablesError,
  onEditVariable,
  onRefreshVariables,
  variablesReady = true,
  variablesScopeActive = true,
}: PartStudioSidebarProps): React.JSX.Element {
  const { t } = useTranslation();
  const openFeatureDialog = usePartStudioStore((s) => s.openFeatureDialog);
  // S3b P2-2：变量整表写的共享互斥（树删除 × 对话框提交共用同一个门）。
  const beginVariablesWrite = usePartStudioStore((s) => s.beginVariablesWrite);
  const endVariablesWrite = usePartStudioStore((s) => s.endVariablesWrite);

  // T6：树上「编辑…」→ FeatureDialog（store.dialog 寻址，画布内联渲染；
  // M4-T6 起 edit 模式——featureId 即宿主重挂 key，featureName/featureType
  // 供标题与后续 updateParams 路由）。
  const handleEdit = React.useCallback(
    (node: TreeNode) => {
      // 特征镜像首版无 updateParams 通道：不开通用参数对话框（会显示与载荷
      // 不匹配的距离/草图字段），诚实提示删除重建（ADR-0011 切片 4）。
      if ('type' in node && node.type === 'featureMirror') {
        IModelApp.notifications.outputMessage(new NotifyMessageDetails(
          OutputMessagePriority.Info,
          t('partStudio.featureDialog.featureMirrorEditUnsupported'),
        ));
        return;
      }
      openFeatureDialog({
        mode: 'edit',
        featureId: node.id,
        featureName: node.name,
        featureType: 'type' in node ? node.type : '',
      });
    },
    [openFeatureDialog, t],
  );

  // B6 M-A5 T2：toast 通道（FeatureDialog/保存错误面同款 IModelApp.notifications）。
  const notify = React.useCallback(
    (priority: OutputMessagePriority, message: string) => {
      IModelApp.notifications.outputMessage(new NotifyMessageDetails(priority, message));
    },
    [],
  );

  /**
   * v1.70：树内联重命名（Onshape 零件/特征行同形）。特征与零件各走对应写 RPC；
   * 成功/失败 toast，不乐观改树（refresh 归 RPC 成功后的读面刷新与
   * txns.onCommitted）。只读/未接线诚实拒收。
   */
  /**
   * 2026-11-13：零件删除（HITL 后）——删除驱动该零件的 NEW-body 特征，并以其
   * bodyKey 作为 deleteFeature.targetBodyId；成功/失败 toast，不乐观改树。
   */
  const handleDeletePart = React.useCallback(
    async (node: TreeNode, featureId: string, bodyKey: string): Promise<void> => {
      if (!canEdit)
        return;
      if (!applyOp) {
        notify(OutputMessagePriority.Error, t('partStudio.tree.deletePartFailed', { message: t('partStudio.tree.unsupported') }));
        return;
      }
      try {
        const result = await applyOp({ kind: 'deleteFeature', featureId, targetBodyId: bodyKey });
        if (result.ok) {
          notify(OutputMessagePriority.Success, t('partStudio.tree.deletePartSuccess', { name: node.name }));
        } else {
          notify(OutputMessagePriority.Error, t('partStudio.tree.deletePartFailed', { message: result.error }));
        }
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.tree.deletePartFailed', { message: err instanceof Error ? err.message : String(err) }),
        );
      }
    },
    [applyOp, canEdit, notify, t],
  );

  const handleRename = React.useCallback(
    async (node: TreeNode, name: string): Promise<void> => {
      if (!canEdit) {
        notify(OutputMessagePriority.Warning, t('partStudio.tree.readonlyHint'));
        return;
      }
      const rpc = isFeatureNode(node) ? renameFeature : renameBody;
      if (!rpc) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.tree.renameFailed', { message: t('partStudio.tree.unsupported') }),
        );
        return;
      }
      try {
        const result = await rpc(node.id, name);
        if (result.ok) {
          notify(OutputMessagePriority.Success, t('partStudio.tree.renameSuccess', { name: result.name }));
        } else {
          notify(OutputMessagePriority.Error, t('partStudio.tree.renameFailed', { message: result.error }));
        }
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.tree.renameFailed', { message: err instanceof Error ? err.message : String(err) }),
        );
      }
    },
    [canEdit, notify, renameBody, renameFeature, t],
  );

  /**
   * W41 S10（Onshape live 2026-11-18）：树草图行「复制草图」——从特征树条目
   * 落库 params（entities+constraints，与草图显示/编辑同源）构造「全部曲线」
   * 选择，经 `copySketchById` 写入会话剪贴板；草图内空白菜单「粘贴草图图元」
   * 消费同一剪贴板（跨草图粘贴闭环）。空草图复制 0 项：不覆盖既有剪贴板、
   * 不报错（live 未证提示形态）。params 不可读/异常才可见报错，不静默。
   */
  const handleCopySketch = React.useCallback(
    (sketchId: string) => {
      const entry = entries?.find((candidate) => candidate.id === sketchId);
      // R1（review2）：树行 params 必须经 v2 读面消费——非法 v2 行身份/草图
      // params（revision/region 等）→ fail-closed，绝不把拒绝的读面复制进
      // 会话剪贴板（粘贴会把这些图元写进模型）。
      if (entry === undefined) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.sketch.copySketchFailed', { message: t('partStudio.tree.unsupported') }),
        );
        return;
      }
      const entryIdentity = readFeatureTreeEntryIdentity(entry, `featureTree:${sketchId}`);
      if (entryIdentity.kind === 'invalid') {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.sketch.copySketchFailed', { message: formatRpcV2Issue(entryIdentity.issue) }),
        );
        return;
      }
      const sketchIdentity = readSketchIdentity(entry.params, `sketch:${sketchId}.params`);
      if (sketchIdentity.kind === 'invalid') {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.sketch.copySketchFailed', {
            message: sketchIdentity.issue === undefined
              ? 'rpc-v2/invalid-envelope'
              : formatRpcV2Issue(sketchIdentity.issue),
          }),
        );
        return;
      }
      try {
        const params = entry.params as { entities?: unknown; constraints?: unknown } | undefined;
        if (!params || !Array.isArray(params.entities) || !Array.isArray(params.constraints)) {
          notify(
            OutputMessagePriority.Error,
            t('partStudio.sketch.copySketchFailed', { message: t('partStudio.tree.unsupported') }),
          );
          return;
        }
        copySketchById(
          sketchId,
          params.entities as SketchEntityDto[],
          params.constraints as SketchConstraintDto[],
        );
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.sketch.copySketchFailed', {
            message: err instanceof Error ? err.message : String(err),
          }),
        );
      }
    },
    [entries, notify, t],
  );

  /**
   * W44 S13（Onshape live 2026-11-19 probe w46b）：树草图行「粘贴到草图中」——
   * 把会话剪贴板实例化进目标草图（原位、id 重映射、内部约束随集），经一次
   * 标准 `updateSketch` op 提交（可撤销）；**不打开草图**（live 实测：空目标
   * 草图粘贴后无草图对话框，重开可见复制几何）。目标 params 不可读/剪贴板空/
   * 后端拒收均可见报错，不静默；canEdit=false 防御性拒收。
   */
  const handlePasteSketch = React.useCallback(
    async (sketchId: string) => {
      if (!canEdit) return;
      // R3（review3）：先过目标树行 v2 写门（菜单同门禁用；此处防御性拒收
      // 程序化/陈旧路径）。命中即稳定诊断 + 零读面/零 updateSketch。
      const targetGate = pasteSketchTargetGate(
        entries?.find((candidate) => candidate.id === sketchId),
      );
      if (targetGate !== undefined) {
        const gateIssue = pasteSketchTargetGateIssue(targetGate);
        const reason = gateIssue !== undefined
          ? formatRpcV2Issue(gateIssue)
          : targetGate.kind === 'missing'
            ? t('partStudio.tree.unsupported')
            : t('partStudio.rpcV2.editBlocked');
        notify(
          OutputMessagePriority.Error,
          t('partStudio.sketch.pasteSketchFailed', { message: reason }),
        );
        return;
      }
      if (!applyOp) {
        console.warn(`[part-studio] 粘贴到草图 ${sketchId}（applyOp 未接线）`);
        return;
      }
      // P2（W44 复核）：目标草图必须**新鲜读面**。树 entries.params 可能落后于
      // 后端（另一标签页/外部编辑/刷新失败），wholesale updateSketch 用旧快照
      // 会静默回退已提交编辑（且 undo 只能回到旧快照）。
      let sketch: SketchDto | undefined;
      try {
        if (readSketch) {
          sketch = await readSketch(sketchId);
        } else {
          const connectionKey = connection?.key;
          if (!connectionKey) throw new Error(t('partStudio.sketch.noConnection'));
          const scopeArgs = sketchReadScopeArgs(scopeMode, partStudioId);
          sketch = await LubanFeatureRpcInterface.getClient()
            .getSketch(connectionKey, sketchId, ...scopeArgs);
        }
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.sketch.readSketchFailed', {
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return;
      }
      if (!sketch || !Array.isArray(sketch.entities) || !Array.isArray(sketch.constraints)) {
        notify(OutputMessagePriority.Error, t('partStudio.sketch.sketchNotFound'));
        return;
      }
      // R2-WEB：粘贴目标草图统一走 v2 读入口；非法 v2 拒收整张读面 → 零写。
      try {
        const targetRead = readSketchOrThrow(sketch, `sketch:${sketchId}`);
        sketch = targetRead.sketch;
        // R3（review3）：树行可能落后于后端——新鲜读面声明 paramsVersion:2
        // 时同样按 v2 编辑门 fail-closed（legacy updateSketch 不得改写 v2 代际）。
        if (targetRead.identity.paramsVersion === 2) {
          notify(
            OutputMessagePriority.Error,
            t('partStudio.sketch.pasteSketchFailed', {
              message: t('partStudio.rpcV2.editBlocked'),
            }),
          );
          return;
        }
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.sketch.readSketchFailed', {
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return;
      }
      // 合并/重映射在 try 内：params 形态异常（null/缺 refs）不得变成未处理拒绝。
      try {
        const result = pasteSketchClipboard(sketch.entities, sketch.constraints);
        if (!result.ok) {
          notify(
            OutputMessagePriority.Error,
            result.reason === 'empty'
              ? t('partStudio.sketch.pasteClipboardEmpty')
              : t('partStudio.sketch.pasteSketchFailed', {
                message: t('partStudio.sketch.pasteClipboardInvalid'),
              }),
          );
          return;
        }
        const applied = await applyOp({
          kind: 'updateSketch',
          sketchId,
          entities: result.entities,
          constraints: result.constraints,
        });
        if (!applied.ok) {
          notify(
            OutputMessagePriority.Error,
            t('partStudio.sketch.pasteSketchFailed', { message: applied.error ?? '' }),
          );
        }
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.sketch.pasteSketchFailed', {
            message: err instanceof Error ? err.message : String(err),
          }),
        );
      }
    },
    [applyOp, canEdit, connection?.key, entries, notify, partStudioId, readSketch, scopeMode, t],
  );

  /**
   * 特征删除（HITL 已在 FeatureTree 确认）：草图行走 shared v1.3 `deleteSketch`
   *（私有后端 `checkSketchDeletable` 校验存在性 + 被特征引用即诚实拒收；
   * `applyDeleteSketch` 清投影驱动边后删元素）；其余行走 `deleteFeature`，
   * targetBodyId 仅在映射存在时携带（N≤1 legacy 缺省）。成功/失败 toast，
   * 不乐观改树（refresh 归 applyOp 内 onCommitted）。canEdit=false 防御性拒收。
   */
  const handleDelete = React.useCallback(
    async (node: TreeNode, targetBodyId?: string): Promise<void> => {
      if (!canEdit) return;
      if (!applyOp) {
        console.warn(`[part-studio] 删除 ${node.name}（applyOp 未接线）`);
        return;
      }
      try {
        const op: FeatureOp = isSketchNode(node)
          ? { kind: 'deleteSketch', sketchId: node.id }
          : {
            kind: 'deleteFeature',
            featureId: node.id,
            ...(targetBodyId ? { targetBodyId } : {}),
          };
        const result = await applyOp(op);
        if (result.ok) {
          notify(OutputMessagePriority.Success, t('partStudio.tree.deleteSuccess', { name: node.name }));
        } else {
          notify(OutputMessagePriority.Error, t('partStudio.tree.deleteFailed', { message: result.error }));
        }
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.tree.deleteFailed', { message: err instanceof Error ? err.message : String(err) }),
        );
      }
    },
    [applyOp, canEdit, notify, t],
  );

  /**
   * 特征抑制/取消抑制：真实 op 载荷 = setFeatureSuppressed；toast 与删除同口径。
   * canEdit=false 防御性拒收（菜单项已在 FeatureTree 侧禁用）。
   */
  const handleSuppress = React.useCallback(
    async (node: FeatureNode, suppressed: boolean): Promise<void> => {
      if (!canEdit) return;
      if (!applyOp) {
        console.warn(`[part-studio] ${suppressed ? '抑制' : '取消抑制'} ${node.name}（applyOp 未接线）`);
        return;
      }
      try {
        const result = await applyOp({ kind: 'setFeatureSuppressed', featureId: node.id, suppressed });
        if (result.ok) {
          notify(OutputMessagePriority.Success, t('partStudio.tree.suppressSuccess', { name: node.name }));
        } else {
          notify(OutputMessagePriority.Error, t('partStudio.tree.suppressFailed', { message: result.error }));
        }
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.tree.suppressFailed', { message: err instanceof Error ? err.message : String(err) }),
        );
      }
    },
    [applyOp, canEdit, notify, t],
  );

  /**
   * ADR-0020 S3b（D6）：变量删除——整表覆写 `updateVariables`（后端权威求值/
   * 重解引用草图；被引用变量删除失败 = 零变更 + 明确错误，不做静默级联）。
   * 可撤销（标准 FeatureOp 事务）；无确认框（与特征树删除一致）。
   */
  const handleDeleteVariable = React.useCallback(
    async (variableId: string): Promise<void> => {
      if (!canEdit) return;
      // P2-1：读面未成功落位（含读取失败）→ 整表写禁止（否则覆盖不可读表）。
      // loading 优先（正常刷新不报读取失败）；未连接/PS 未就绪与读失败分开。
      const writeBlock = variableWriteBlockReason({
        loading: variablesLoading,
        ready: variablesReady,
        scopeActive: variablesScopeActive,
        error: variablesError,
      });
      if (writeBlock !== undefined) {
        notify(OutputMessagePriority.Error, t(variableWriteBlockI18nKey(writeBlock)));
        return;
      }
      const variable = variables?.find((candidate) => candidate.id === variableId);
      if (!variable) return;
      if (!applyOp) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.tree.deleteFailed', { message: t('partStudio.tree.unsupported') }),
        );
        return;
      }
      // P2-2：与对话框提交共享的写入互斥；失败即说明另一表面正在写。
      if (!beginVariablesWrite()) {
        notify(OutputMessagePriority.Warning, t('partStudio.variables.errors.busy'));
        return;
      }
      try {
        const result = await applyOp({
          kind: 'updateVariables',
          variables: removeVariable(variables ?? [], variableId),
        });
        if (result.ok) {
          // 先等变量表刷新落位，再清写门/给成功提示（P2-5 / P3-3）。
          await onRefreshVariables?.();
          notify(
            OutputMessagePriority.Success,
            t('partStudio.variables.tree.deleteSuccess', { name: variable.name }),
          );
        } else {
          notify(
            OutputMessagePriority.Error,
            t('partStudio.variables.tree.deleteFailed', { message: result.error }),
          );
        }
      } catch (err) {
        notify(
          OutputMessagePriority.Error,
          t('partStudio.variables.tree.deleteFailed', {
            message: err instanceof Error ? err.message : String(err),
          }),
        );
      } finally {
        endVariablesWrite();
      }
    },
    [
      applyOp, beginVariablesWrite, canEdit, endVariablesWrite, notify,
      onRefreshVariables, t, variables, variablesError, variablesLoading,
      variablesReady, variablesScopeActive,
    ],
  );

  return (
    <aside className="part-studio-sidebar" data-testid="part-studio-sidebar">
      {/* 200px 树面板（Onshape 40px 面板选择条由 PartStudioPanelRail 独立承载）。 */}
      <FeatureTree
        entries={entries}
        pendingSketchName={pendingSketchName}
        loading={loading}
        error={error}
        onRetry={onRetry}
        connection={connection}
        partStudioId={partStudioId}
        bodies={bodies}
        consumedBodyKeys={consumedBodyKeys}
        bodiesLoading={bodiesLoading}
        bodiesError={bodiesError}
        viewport={viewport}
        onEdit={handleEdit}
        onCopySketch={handleCopySketch}
        onPasteSketch={handlePasteSketch}
        onDelete={handleDelete}
        onSuppress={handleSuppress}
        onRename={handleRename}
        onDeletePart={handleDeletePart}
        onIsolatePart={onIsolatePart}
        canEdit={canEdit}
        bodyTransparency={bodyTransparency}
        onBodyTransparencyChange={onBodyTransparencyChange}
        variables={variables}
        variablesLoading={variablesLoading}
        variablesError={variablesError}
        onEditVariable={onEditVariable}
        onDeleteVariable={(variableId) => { void handleDeleteVariable(variableId); }}
      />
      {/* Onshape 树右缘收起钮（live：33×34，悬于画布左缘中部；本阶段 UI 占位）。 */}
      <button
        type="button"
        className="part-studio-tree-toggle"
        aria-label={t('partStudio.sidebar.toggleTree')}
        title={t('partStudio.sidebar.toggleTree')}
        data-testid="part-studio-tree-toggle"
      >
        <OnshapeIcon name="treelist-button" size={20} />
      </button>
    </aside>
  );
}
