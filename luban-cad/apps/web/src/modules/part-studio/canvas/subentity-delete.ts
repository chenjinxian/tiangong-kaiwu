/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B6 M-A5.2 / N3B：**edge** 删除通道（HITL 确认后的宿主动作）。
 *
 * 用选择条目的**持久拓扑 id** 调 editor 的 SolidModeling 命令
 * `deleteSubEntities`（OperationType.DeleteSubEntity=22），随后保存 briefcase
 * 事务——可撤销由 BriefcaseTxns 标准通道保证。
 *
 * N3B/N3C fail-closed（ADR-MAP-10 S-K3）：子实体删除是 **edge-only 严格
 * 白名单**。本函数在 `startCommand`、geometry cache 创建与任何 native IPC
 * 之前：face 统一抛稳定 `blocked-kernel`；其它 kind/畸形结构统一抛稳定
 * `blocked-unknown-capability` —— 非 edge 不走本通道、不缓存、不写事务，
 * 也不得被吞成 undefined/no-op。
 *
 * 边界：
 * - 选择条目携带**持久拓扑 id**（`topologyId`）；删除前在同一 SolidModeling
 *   命令内建几何缓存，并用 `edgesFromOwnId` 反查 cache id——不依赖拾取工具
 *   会话级的 cache id（工具/命令切换后仍可寻址）；
 * - 子实体删除不是特征 op（不经过 FeatureService）；树刷新由
 *   `connection.txns.onCommitted` 的既有 refresh 通道带动；
 * - 只删除**主选择**一个 edge（多选删除暂不开放，避免不同 owner 混删）；
 *   任何非 edge 条目（含非主选择 / 畸形）整单拒绝。
 */
import type { BriefcaseConnection } from '@itwin/core-frontend';
import {
  BLOCKED_CAPABILITY_CODES,
  BLOCKED_CAPABILITY_MESSAGES,
  classifyDeleteSubEntitiesParams,
  editorBuiltInCmdIds,
  SubEntityType,
  throwBlockedCapability,
} from '@itwin/editor-common';
import { EditTools, solidModelingIpc } from '@itwin/editor-frontend';
import { withExclusiveBrepCommand } from '../internal/brep-command-coordinator.js';
import type { CanvasSelection } from '../types.js';
import { assertEdgeOnlySubEntityDeleteSelection } from './face-delete-policy.js';

// N3D (N3-REVIEW2 P2): native returns cache ids as decimal strings. Do NOT use
// bare `Number(id)`: "" and " " both become 0, silently addressing a real cache
// id. Accept only non-empty decimal digit strings that fit a safe JS integer.
const DECIMAL_CACHE_ID = /^[0-9]+$/;

function parseCacheSubEntityId(rawId: unknown): number | undefined {
  if ('string' !== typeof rawId || !DECIMAL_CACHE_ID.test(rawId))
    return undefined;
  const id = Number(rawId);
  return Number.isSafeInteger(id) ? id : undefined;
}

export async function deleteSelectedSubEntity(
  connection: BriefcaseConnection,
  selection: readonly CanvasSelection[],
): Promise<void> {
  // N3B/N3C：子实体删除是 edge-only 严格白名单（face=blocked-kernel，其它
  // kind/畸形=blocked-unknown-capability）——必须在命令/缓存/native 之前拒绝。
  assertEdgeOnlySubEntityDeleteSelection(selection);

  const primary = selection[selection.length - 1];
  if (!primary || primary.kind !== 'edge') {
    throw new Error('子实体删除只接受 edge 主选择（face 由 blocked-kernel 拒绝）');
  }
  if (!primary.ownerBodyKey) {
    throw new Error('边删除缺少 ownerBodyKey');
  }
  if (!primary.topologyId) {
    throw new Error('边删除缺少持久 topologyId（请重新拾取边）');
  }

  // 闭包内不保留属性窄化：先取出已校验值（协调器队列闭包可能延后执行）。
  const ownerBodyKey = primary.ownerBodyKey;
  const topologyId = primary.topologyId;

  await withExclusiveBrepCommand(async () => {
    await EditTools.startCommand<string>({
      commandId: editorBuiltInCmdIds.cmdSolidModeling,
      iModelKey: connection.key,
    });

    // 同一命令内建缓存：后续反查/删除操作依赖它；不同命令的 cache id 不跨用。
    const created = await solidModelingIpc.createElementGeometryCache(ownerBodyKey, {
      parts: true, curves: false, surfaces: true, solids: true, other: false,
    });
    if (!created) {
      throw new Error('无法为所选体建立几何缓存');
    }

    // 集语义（ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07）：边删除须覆盖同 id 的全部分裂片；
    // edgesFromOwnId 的公开契约即分裂片集合，默认 allowMultiple:true（原生 op36 默认 Unique）。
    const ids = await solidModelingIpc.edgesFromOwnId(ownerBodyKey, topologyId.nodeId, topologyId.entityId);
    if (!ids || ids.length === 0) {
      throw new Error('无法按持久拓扑 id 反查边（几何已变化，请重新拾取）');
    }

    // 与 editor 同一 edge-only helper：native 反查得到的 id 若不能构成合法的
    // edge 记录（如非数值/越界），在 deleteSubEntities IPC 之前稳定拒绝。
    // N3D：先按 wire 规则校验十进制字符串，空串/空白不得被 Number() 隐式转成 0。
    const subEntities = ids.map((rawId) => {
      const id = parseCacheSubEntityId(rawId);
      if (undefined === id) {
        throwBlockedCapability(BLOCKED_CAPABILITY_CODES.unknown,
          `${BLOCKED_CAPABILITY_MESSAGES.deleteSubEntitiesNotEdgeOnly} (cache id ${JSON.stringify(rawId)} is not a non-empty decimal integer)`);
      }
      return { id, type: SubEntityType.Edge };
    });
    const blocked = classifyDeleteSubEntitiesParams({ subEntities });
    if (undefined !== blocked) {
      throwBlockedCapability(blocked, blocked === BLOCKED_CAPABILITY_CODES.kernel
        ? BLOCKED_CAPABILITY_MESSAGES.deleteFace
        : BLOCKED_CAPABILITY_MESSAGES.deleteSubEntitiesNotEdgeOnly);
    }

    const result = await solidModelingIpc.deleteSubEntities(
      ownerBodyKey,
      { subEntities },
      {
        writeChanges: true,
        requestId: `LubanCAD.DeleteSubEntity:${ownerBodyKey}:${primary.id}`,
      },
    );
    if (!result) {
      throw new Error('deleteSubEntities 未返回几何结果（内核拒收或目标已变化）');
    }

    // 5.9 起标记 deprecated，但仍是 briefcase 提交的标准入口（useUndoRedo/useBriefcaseConnection 同口径）。
    await connection.saveChanges('LubanCAD: delete edge');
  });
}
