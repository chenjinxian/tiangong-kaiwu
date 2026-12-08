/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * TreeRow（M3 Task 5）：双段树行——名称呈现三态（os-11 采集对齐）：
 * - 错误红显（data-error，重生成失败的特征红色显示）；
 * - 抑制斜体（data-suppressed）；
 * - 隐藏淡显（data-hidden，画布隐藏集叠加后的有效态）。
 * T6 增：活动草图红显（data-sketch-active——os-30 草图模式树红显进行中草图；
 * store.sketch 驱动，FeatureTree 传入）。
 * M6-a T7 增：草图节点行图标（SvgDraw——iTwinUI 既有图标库中最贴近草图的
 * 铅笔/绘制形，采集的 Onshape 草图 SVG 复用评估归 M6-c UI 1:1 再校）+
 * 行双击路由（onDoubleClick——sketch 节点进草图模式，FeatureTree 裁决注入）。
 * 行点击选中（写 store.tree.selectedNodeIds → 画布 emphasize 联动）、行右键
 * 交 FeatureTree 弹菜单。重命名内联编辑态（editing）由 FeatureTree 驱动。
 *
 * B6 M-A5 T2：行结构改为 wrapper（div）包主行按钮 + 尾部逐 body 可见性 eye
 * （IconButton——按钮不可嵌套，eye 与主行按钮同级）。主行按钮保持原
 * data-testid/class/可访问名与点击/右键/双击语义；eye 仅 part 行渲染，
 * aria-pressed=有效隐藏态，点击 stopPropagation 不触发主行选中。
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { OnshapeIcon } from '../icons/onshape-icons.js';
import type { FeatureNode, PartNode } from '../types.js';
import { FeatureTypeIcon } from './FeatureTypeIcon.js';

/** 树行节点（特征段 | 零件段并集口径）。 */
export type TreeNode = FeatureNode | PartNode;

/** M6-a T7：草图节点判型（特征段且 type='sketch'——图标/双击/菜单三路共用）。 */
export function isSketchNode(node: TreeNode): boolean {
  return 'type' in node && node.type === 'sketch';
}

/**
 * 特征节点判型（FeatureNode 持 type/isSuppressed；PartNode 无 type）。
 * 菜单分支用**正谓词**（isFeatureNode）而非反向判型：PartNode 结构上是
 * FeatureNode 的宽化子型，`!('type' in node)` 的否定分支会被 TS 排成 never。
 */
export function isFeatureNode(node: TreeNode): node is FeatureNode {
  return 'type' in node;
}

/**
 * B6 M-A5 T2：part 行判型（FeatureNode 持 type；PartNode 无 type）。
 * part 行守卫判据：eye 仅在 part 行渲染（菜单分支走 isFeatureNode）。
 */
export function isPartNode(node: TreeNode): node is PartNode {
  return !('type' in node);
}

export interface TreeRowProps {
  node: TreeNode;
  /** 选中态（store.tree.selectedNodeIds 含本行 id）。 */
  selected: boolean;
  /** 活动草图态（os-30：草图模式红显活动草图行；T6 增）。 */
  sketchActive?: boolean;
  /** 行点击（FeatureTree 写 store + 关菜单）。 */
  onSelect: (node: TreeRowProps['node']) => void;
  /** 行右键（FeatureTree 打开上下文菜单）。 */
  onContextMenu: (node: TreeRowProps['node'], event: React.MouseEvent) => void;
  /** 行双击（M6-a T7：sketch 节点进草图模式编辑；非 sketch 节点 FeatureTree 不注入）。 */
  onDoubleClick?: (node: TreeRowProps['node']) => void;
  /** 重命名内联编辑态（null=非编辑；初始值=当前名）。 */
  editing: boolean;
  onCommitRename: (node: TreeNode, name: string) => void;
  onCancelRename: () => void;
  /**
   * B6 M-A5 T2：逐 body 可见性切换（仅 part 行渲染 eye；FeatureTree 注入
   * hideNodes/showNodes 会话态通道——不直接触 EmphasizeElements，由 FeatureTree
   * 的 consumed∪manual neverDrawn effect 重算）。
   */
  onToggleVisibility?: (node: TreeNode) => void;
}

/** 节点有效隐藏态（data-hidden 呈现依据）。 */
export function isNodeHidden(node: TreeNode): boolean {
  return node.isHidden;
}

const volumeFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** W1.5b：零件行体积文案（mm³；数据来自质量属性读面，不参与拾取/事实源）。 */
export function formatPartVolume(volumeMm3: number): string {
  return `${volumeFormatter.format(volumeMm3)} mm³`;
}

export function TreeRow({
  node,
  selected,
  sketchActive = false,
  onSelect,
  onContextMenu,
  onDoubleClick,
  editing,
  onCommitRename,
  onCancelRename,
  onToggleVisibility,
}: TreeRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const suppressed = 'isSuppressed' in node && node.isSuppressed;
  const errored = 'hasError' in node && !!node.hasError;
  const hidden = isNodeHidden(node);
  const partRow = isPartNode(node);
  // R2-WEB：v1.88 只读 v2 身份（显示/诊断；不参与选择/写载荷）。
  const featureIdentity = !partRow ? node.identity : undefined;
  const bodyIdentity = partRow ? node.identity : undefined;
  const identityInvalid = featureIdentity?.kind === 'invalid' || bodyIdentity?.kind === 'invalid';
  const identityV2 = featureIdentity?.kind === 'v2' || bodyIdentity?.kind === 'v2';
  const identityTitle = featureIdentity?.kind === 'v2'
    ? [
      featureIdentity.featureInstanceId,
      featureIdentity.paramsVersion === undefined ? undefined : `paramsVersion=${featureIdentity.paramsVersion}`,
      featureIdentity.paramsDigest,
    ].filter((part): part is string => part !== undefined).join(' · ')
    : bodyIdentity?.kind === 'v2'
      ? [bodyIdentity.bodyId, bodyIdentity.partId].filter((part): part is string => part !== undefined).join(' · ')
      : undefined;
  const identityError = featureIdentity?.kind === 'invalid'
    ? featureIdentity.issue
    : bodyIdentity?.kind === 'invalid'
      ? bodyIdentity.issue
      : undefined;

  React.useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const handleRenameKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onCommitRename(node, event.currentTarget.value.trim());
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCancelRename();
    }
  };

  const className = [
    'part-studio-tree-row',
    selected ? 'part-studio-tree-row--selected' : '',
    errored ? 'part-studio-tree-row--error' : '',
    suppressed ? 'part-studio-tree-row--suppressed' : '',
    hidden ? 'part-studio-tree-row--hidden' : '',
    sketchActive ? 'part-studio-tree-row--sketch-active' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <li>
      {editing ? (
        <input
          ref={inputRef}
          type="text"
          className="part-studio-tree-row__input"
          aria-label={t('partStudio.tree.rename')}
          defaultValue={node.name}
          onKeyDown={handleRenameKeyDown}
          onBlur={(event) => {
            const name = event.currentTarget.value.trim();
            if (name !== '' && name !== node.name) {
              onCommitRename(node, name);
            } else {
              onCancelRename();
            }
          }}
        />
      ) : (
        <div className="part-studio-tree-row-wrapper">
          <button
            type="button"
            className={className}
            data-testid={`tree-row-${node.id}`}
            data-error={errored ? 'true' : undefined}
            data-suppressed={suppressed ? 'true' : undefined}
            data-hidden={hidden ? 'true' : undefined}
            data-sketch-active={sketchActive ? 'true' : undefined}
            data-feature-instance-id={featureIdentity?.kind === 'v2' ? featureIdentity.featureInstanceId : undefined}
            data-feature-ref-version={featureIdentity?.kind === 'v2' && featureIdentity.refVersion !== undefined ? String(featureIdentity.refVersion) : undefined}
            data-params-version={featureIdentity?.kind === 'v2' && featureIdentity.paramsVersion !== undefined ? String(featureIdentity.paramsVersion) : undefined}
            data-params-digest={featureIdentity?.kind === 'v2' ? featureIdentity.paramsDigest : undefined}
            data-body-id={bodyIdentity?.kind === 'v2' ? bodyIdentity.bodyId : undefined}
            data-part-id={bodyIdentity?.kind === 'v2' ? bodyIdentity.partId : undefined}
            data-v2-error={identityError?.code}
            data-v2-error-path={identityError?.path}
            aria-current={selected ? 'true' : undefined}
            onClick={() => onSelect(node)}
            onContextMenu={(event) => onContextMenu(node, event)}
            onDoubleClick={onDoubleClick ? () => onDoubleClick(node) : undefined}
          >
            {/* 2026-11-02：每个特征/零件行都带 17px 类型图标（Onshape 树）。 */}
            <FeatureTypeIcon node={node} />
            <span className="part-studio-tree-row__name">{node.name}</span>
            {/* R2-WEB：v2 身份徽标（只读；title 展示 canonical id/revision）。 */}
            {identityV2 && (
              <span
                className="part-studio-tree-row__v2-badge"
                data-testid={`tree-row-v2-badge-${node.id}`}
                title={identityTitle}
              >
                {t('partStudio.rpcV2.badge')}
              </span>
            )}
            {identityInvalid && identityError !== undefined && (
              <span
                className="part-studio-tree-row__v2-badge part-studio-tree-row__v2-badge--error"
                data-testid={`tree-row-v2-error-${node.id}`}
                title={`${identityError.code} @ ${identityError.path}`}
              >
                {t('partStudio.rpcV2.badge')}
              </span>
            )}
            {partRow && 'volumeMm3' in node && node.volumeMm3 !== undefined && Number.isFinite(node.volumeMm3) && (
              <span
                className="part-studio-tree-row__volume"
                data-testid={`tree-row-volume-${node.id}`}
                title={t('partStudio.tree.bodyVolumeTitle')}
              >
                {formatPartVolume(node.volumeMm3)}
              </span>
            )}
          </button>
          {/* B6 M-A5 T2：逐 body 可见性 eye（仅 part 行；按钮不可嵌套——与主行
              按钮同级）。stopPropagation 保证不触发行选中。 */}
          {partRow && onToggleVisibility && (
            <button
              type="button"
              className="part-studio-tree-row__visibility"
              aria-label={t(hidden ? 'partStudio.tree.showBody' : 'partStudio.tree.hideBody')}
              title={t(hidden ? 'partStudio.tree.showBody' : 'partStudio.tree.hideBody')}
              data-testid={`tree-row-visibility-${node.id}`}
              aria-pressed={hidden}
              onClick={(event) => {
                event.stopPropagation();
                onToggleVisibility(node);
              }}
            >
              <OnshapeIcon name={hidden ? 'eye_closed' : 'eye_open'} size={16} />
            </button>
          )}
        </div>
      )}
    </li>
  );
}
