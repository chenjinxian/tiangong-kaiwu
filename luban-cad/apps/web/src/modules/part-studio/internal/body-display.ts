/**
 * ADR-0017 追补：零件读面的「真实体」投影（UI 唯一显示口径）。
 *
 * 后端每个 Part Studio 初始化时都会建一个 **init BodySolid**（占位载体，无
 * FeatureDrive 源、无几何）。Onshape 空 Part Studio 的「零件数」为 0，而
 * 直接透传会让空文档显示 “Body 1 0 mm³”，并把默认基准面误判为「有实体」
 * 而隐藏。本投影只保留：
 * - active ∧ authored body；
 * - 有 sourceFeatureId 的（正常特征驱动体）；
 * - 无源但**确有几何**的（imported/直改副本，需体积证据）；无源且体积为 0/未知
 *   时仅在「树上存在产体特征」时乐观保留（等待体积读数，避免误藏真实副本）。
 */

import type { BodyInfo } from '@luban-cad/shared';
import type { FeatureTreeEntry } from '@luban-cad/shared';
import { readBodyIdentity, type RpcV2Issue } from './rpc-v2-readsurface.js';

export interface TrustedBodyRead {
  /** v2 身份合法的 body 读面（legacy 与合法 v2 均保留；顺序不变）。 */
  readonly bodies: BodyInfo[];
  /** 非法 v2 body 的稳定诊断（UI 必须可见；不得静默消失）。 */
  readonly issues: RpcV2Issue[];
}

/**
 * R2-WEB：**唯一** body 信任边界。所有按 bodyKey 的生产路径（树行 / 视口选择 /
 * BRep 拓扑 / 对话框 owner 推导 / Ribbon inputFaces / Sketch Use）必须消费
 * 同一份 trusted 结果；非法 v2 body 不进入任何写目标或交互，但诊断必须可见。
 */
export function readTrustedBodies(
  bodies: readonly BodyInfo[] | undefined,
): TrustedBodyRead | undefined {
  if (bodies === undefined) return undefined;
  const trusted: BodyInfo[] = [];
  const issues: RpcV2Issue[] = [];
  bodies.forEach((body, index) => {
    const identity = readBodyIdentity(body, `bodies[${index}]`);
    if (identity.kind === 'invalid') issues.push(identity.issue);
    else trusted.push(body);
  });
  return { bodies: trusted, issues };
}

/** trusted bodyKey 集（undefined=读面不可用，调用方保持 legacy 放行语义）。 */
export function trustedBodyKeySet(
  bodies: readonly BodyInfo[] | undefined,
): ReadonlySet<string> | undefined {
  const read = readTrustedBodies(bodies);
  return read === undefined ? undefined : new Set(read.bodies.map((body) => body.bodyKey));
}

const BODY_PRODUCING_TYPES: ReadonlySet<string> = new Set([
  'extrude', 'revolve', 'booleanAdd', 'booleanSubtract', 'booleanBodies',
  'loft', 'sweep', 'faceExtrude', 'splitPart', 'pattern', 'mirror', 'transform',
  'cPlane', 'hole', 'shell', 'fillet', 'chamfer', 'moveFace', 'draft',
  // v1.88（ADR-0026 Phase 3）：twistExtrude 产体（combine add/remove 另可改体）。
  'twistExtrude',
]);

/** 树内是否存在可能产出/编辑实体的特征（与页面 BODY_PRODUCING_FEATURE_TYPES 同口径子集）。 */
export function treeHasBodyFeature(entries: readonly FeatureTreeEntry[]): boolean {
  return entries.some((entry) => !entry.suppressed && BODY_PRODUCING_TYPES.has(entry.featureType));
}

/**
 * body 读面 → UI 显示体（不含 init 占位体）。
 * @param massByBodyKey 可选逐体质量（已加载时用于识破 0 体积占位体）。
 */
export function bodiesForDisplay(
  bodies: readonly BodyInfo[],
  entries: readonly FeatureTreeEntry[],
  massByBodyKey?: ReadonlyMap<string, { volume: number }>,
): BodyInfo[] {
  const treeProducing = treeHasBodyFeature(entries);
  return bodies.filter((body) => {
    // R2-WEB：v2 字段在场但非法 → 拒绝该 body 读面，不按 bodyKey 静默回退。
    if (readBodyIdentity(body).kind === 'invalid') return false;
    if (!(body.active && body.authored !== false)) return false;
    if (body.sourceFeatureId !== undefined) return true;
    const volume = massByBodyKey?.get(body.bodyKey)?.volume;
    if (typeof volume === 'number' && Number.isFinite(volume)) return volume > 1e-9;
    // 体积未知：有产体特征时乐观保留（真实直改副本），空文档直接隐藏占位体。
    return treeProducing;
  });
}
