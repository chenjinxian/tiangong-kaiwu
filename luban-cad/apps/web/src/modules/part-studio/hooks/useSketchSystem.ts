/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * useSketchSystem（web M6-a T5）：草图系统数据 hook——退役仓
 * apps/web/features/sketch/hooks/useSketchSystem.ts（M3-b）的**精简移植**。
 *
 * 与 M3-b 的差异（诚实登记）：
 * - 活动身份源换位：M3-b 的 openSketch/closeSketch 本地身份（activeIdRef）
 *   收编为 **store 草图切片**（sketch.activeSketchId——SketchDialog 确认链
 *   enterSketch 真 id / 退出草图 exitSketch 归零，M3 Task 6/M6-a T4 既成事实），
 *   hook 不再持身份只随它加载；openSketch/closeSketch/createSketch API 不随迁
 *   （新建走 SketchDialog 的 insertSketch 直通，编辑入口归 T7 树行路由）。
 * - 读面精简：只留 getSketch（活动草图现场解算）；listSketches 摘要表不随迁
 *   （消费面=草图面板，归 F4/后续里程碑挂载时再补）。
 * - 写面不变：applyUpdate → fs.applyOp({kind:'updateSketch', sketchId, entities,
 *   constraints})（复用 useFeatureSystem.applyOp——写租约/刷新/只读门禁由它
 *   负责）；成功 → 重取活动草图（后端重解算后的新坐标+解算状态）；拒收
 *   （ok:false）→ error 状态透出 + 原样返回，不抛异常——工具直接读
 *   FeatureOpResult（拒收文本含 dof/冲突 id，即工具的反馈通道）。
 *   M6-b T5 增 applyConstraintValue：updateSketchConstraint op（尺寸内联
 *   编辑通道，改值重解算），语义与 applyUpdate 同门禁/同透出口径。
 * - 代际防竞态保留（activeEpochRef）：活动身份切换/换连接时 +1，迟到的
 *   getSketch 解析发现代数过期即丢弃（stale-clobber 防覆写）。
 * - txns.onCommitted → refresh 保留（外部编辑通道如 updateSketchConstraint
 *   可改写草图）。
 * - i18n：web 词桶默认 ns（partStudio.sketch.system.*），i18next 单例
 *   直取（同 useFeatureSystem 口径）。
 *
 * **模块级 accessor**（registerSketchSystemAccessor/getSketchSystem）：
 * 解 M3-b 已知坑——`IModelApp.tools.run(toolId)` 无参启动，工具实例无选项
 * 注入通道（M3-b 的 setOptions 只对 runSketchCreateTool 面板入口有效，AI/
 * 键盘/ribbon 路径全部落空）。accessor 由宿主（PartStudioSession）挂载本
 * hook 时注册、卸载注销，工具运行期 getSketchSystem() 取当前实例——
 * 标准化通道，勿再发明第三套。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import i18next from 'i18next';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import {
  type BodyInfo,
  type FeatureOpResult,
  LubanFeatureRpcInterface,
  RpcV2FieldError,
  type SketchConstraintDto,
  type SketchDesignV2Read,
  type SketchDto,
  type SketchEditIdMapEntryV2,
  type SketchEditOpV2,
  type SketchEditRequestV2,
  type SketchEntityDto,
  type SketchExternalReferenceDto,
  type SketchProjectionStatusDto,
  type SketchV2OutputReadReady,
} from '@luban-cad/shared';
import type { UseFeatureSystem } from './useFeatureSystem.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import {
  formatRpcV2Issue,
  readSketchIdentity,
  type SketchIdentityView,
} from '../internal/rpc-v2-readsurface.js';
import {
  type SketchV2DesignReadOutcome,
  type SketchV2DesignView,
  type SketchV2Mode,
  evaluateSketchV2LegacyWriteGate,
  formatSketchV2Issue,
  parseSketchDesignReadV2,
  resolveSketchV2Mode,
  sketchV2LegacyWriteBlockedIssue,
} from '../internal/sketch-v2-readsurface.js';
import {
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
  type SketchV2EditorMode,
  buildSketchEditRequestV2,
  commitSketchV2Edit,
  createSketchEditBatch,
  formatSketchV2EditorIssue,
  resolveSketchV2EditorMode,
  sketchEditBatchPinsFromDesign,
  sketchV2EditorFailure,
} from '../internal/sketch-v2-editor.js';
import {
  formatSketchV2DimensionExpressionIssue,
  resolveSketchV2DimensionExpressionMode,
  type SketchV2DimensionExpressionMode,
} from '../internal/sketch-v2-dimension-expression.js';
import {
  formatSketchV2DrivenDimensionIssue,
  resolveSketchV2DrivenDimensionMode,
  type SketchV2DrivenDimensionMode,
} from '../internal/sketch-v2-driven-dimension.js';
import { designHasDrivenDimensions } from '../internal/sketch-v2-dimensions.js';
import {
  parseSketchV2OutputRead,
  resolveSketchV2OutputUiMode,
} from '../internal/sketch-v2-output-ui.js';
import type { DocumentMode } from '@modules/documents';
import { useWorkspaceRef } from '@common/workspace/use-workspace-ref.js';

/**
 * D-2026-12-08-06 / ADR-MAP-21 §10（default-off）：v2 编辑器入口输入。
 * - 回调形式：builder 已按当前 v2 设计 head 固定三基点，自动分配唯一
 *   opId 与 create 的 draftKey（本批次内关联名，不是身份）；
 * - 数组形式：调用方自带完整 op（仍经 shared 严格解析，duplicate/missing
 *   draft 引用等 fail closed）。
 */
export type SketchV2EditInput =
  | readonly SketchEditOpV2[]
  | ((builder: SketchEditBatchBuilder) => void);

/**
 * R-SKETCH-16（default off）：driven 尺寸 solved 输出的**只读**读取缓存。
 * - 一次 design head（连接 + 活动草图地址 + canonical sketchId/revision/
 *   designHash）最多一次 `getSketchV2Output`；同 head 的 refresh（undo/提交/
 *   重新聚焦）复用结果；
 * - unavailable/结构非法/传输失败也按 head 记忆（同一修订不重试——无重试
 *   风暴；下一修订/重开才重新读取）；全部失败态在显示层回退 nominal + `(ref)`；
 * - 只缓存 handle 级内存，不写模型、不生成输出、不触发 solve；FeatureDialog
 *   的输出读取保持既有按需路径，不共享第二事实源。
 */
type DrivenSolvedOutputOutcome =
  | { readonly kind: 'ready'; readonly output: SketchV2OutputReadReady }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'error' };

interface DrivenSolvedOutputCache {
  /** head key → 已落定结果（含失败态，防止同 head 重复请求）。 */
  readonly entries: Map<string, DrivenSolvedOutputOutcome>;
  /** head key → 在途请求（并发 refresh 共享同一 RPC）。 */
  readonly inflight: Map<string, Promise<DrivenSolvedOutputOutcome>>;
}

/** 内存缓存上限（仅活动会话显示用；超出按插入序淘汰最旧 head）。 */
const DRIVEN_SOLVED_OUTPUT_CACHE_LIMIT = 16;

function drivenSolvedOutputCacheKey(
  connectionKey: string,
  activeSketchId: string,
  design: SketchDesignV2Read,
): string {
  return `${connectionKey}|${activeSketchId}|${design.sketchId}|${design.sketchRevision}|${design.designHash}`;
}

export interface UseSketchSystem {
  /**
   * 当前活动草图（getSketch 读面，含现场解算状态；未进草图模式为 undefined）。
   * V2-B01：shadow/enforce 下 v2 设计读成功时**恒为 undefined**——不向 UI 发布
   * legacy DTO，v1 picker/annotations/dimension editor 因结构缺省不挂载。
   */
  activeSketch?: SketchDto;
  /**
   * S2 UI（2026-11-21）：当前 Briefcase 连接。PIERCE 工具用 `connection.key`
   * 读模型边候选（与 Use 覆盖层同一只读 BRep 通道）；未连接时 undefined。
   */
  connection?: BriefcaseConnection;
  /**
   * S2 UI（2026-11-21）：body 读面（featureSystem.bodies 直通；含 consumed）。
   * 模型边候选来源——`readBrepEdgeHandles` 自行过滤 active authored body。
   */
  bodies?: readonly BodyInfo[];
  loading: boolean;
  error?: string;
  /**
   * R2-WEB（review2 P1）：活动草图读面不可用于写的稳定原因（非法 v2 拒绝/
   * 读取异常）。非 undefined 时 applyUpdate/applyConstraintValue **零写**；
   * 工具据此阻断创建并给稳定错误。读面成功落位即清空。
   */
  readBlockedReason?: string;
  /**
   * v1.85（S1）：活动草图外部引用投影状态（读面同源；旧后端/未进草图时
   * undefined）。`status="failed"` 时宿主渲染 `sketch-projection-status`
   * 标记并按 code 去重发一次失败提示。
   */
  projection?: SketchProjectionStatusDto;
  /**
   * R2-WEB（v1.88）：活动草图只读 v2 投影（paramsVersion/sketchRevision/
   * designHash/regionId）。非法 v2 → kind='invalid' 且 activeSketch 被拒绝；
   * 不进入 store、不参与写载荷。
   */
  v2?: SketchIdentityView;
  /**
   * D-2026-12-08-06 / ADR-MAP-21 §10（default-off）：`VITE_SKETCH_V2_MODE`
   * 生效模式（非法值回落 off）。off 时以下 v2 design 字段恒为空且零
   * `getSketchDesign` RPC——legacy 行为逐字不变。
   */
  sketchV2Mode: SketchV2Mode;
  /** 非法 `VITE_SKETCH_V2_MODE` 的可见稳定诊断（code @ path）；合法/缺省 undefined。 */
  sketchV2ModeIssue?: string;
  /**
   * shadow/enforce：严格解析后的只读 v2 设计（entities/constraints 摘要）。
   * **只读展示**，不进入 store、不参与写载荷、不提供 drag；v2 设计不可用时为空。
   * `activeSketchId` 标记该读面对应的活动草图（仅显示层门，不参与寻址）。
   */
  v2Design?: SketchV2DesignView;
  /**
   * shadow/enforce：v2 设计读面失败/不可用的稳定原文（backend
   * `sketch/not-authorized`/`sketch/format-unavailable`… 或 shared `rpc-v2/*`）。
   * v2 草图出现该错误时 activeSketch 被拒绝（no legacy fallback）且写零派发。
   */
  v2DesignError?: string;
  /**
   * 提交 updateSketch op（乐观整体覆写；后端拒收零变更——拒收文本含 dof/
   * 冲突 id，即工具的反馈通道，不抛异常）。成功 → 重取 activeSketch。
   * v1.85（S1）：`externalRefs` 显式传入即整表覆写（`[]` = 清空）；省略时
   * 保留活动草图已读取的引用表（否则后端 omission guard 拒收所有编辑通道）。
   */
  applyUpdate(
    entities: SketchEntityDto[],
    constraints: SketchConstraintDto[],
    externalRefs?: SketchExternalReferenceDto[],
  ): Promise<FeatureOpResult>;
  /**
   * 改尺寸约束值（历史面板内联编辑通道；面板已删除，保留 API 供标注编辑）——
   * updateSketchConstraint op（distance/radius/diameter/length/offset 类；后端改值重解算并
   * 重写草图 params+几何流，EDE 传播由 op 自带）。就绪门禁/拒收透出语义与
   * applyUpdate 同；成功 → 重取 activeSketch（后端重解算后的新坐标+解算
   * 状态，代际防竞态由 refresh 自带）。
   */
  applyConstraintValue(constraintId: number, value: number): Promise<FeatureOpResult>;
  /**
   * D-2026-12-08-06 / ADR-MAP-21 §10（default-off）：`VITE_SKETCH_V2_EDITOR`
   * 生效模式（非法值回落 off）。编辑器写只在非 off **且**当前设计是 v2 时
   * 可达；只读 `VITE_SKETCH_V2_MODE` 行为不受影响。
   */
  sketchV2EditorMode: SketchV2EditorMode;
  /** 非法 `VITE_SKETCH_V2_EDITOR` 的可见稳定诊断（code @ path）；合法/缺省 undefined。 */
  sketchV2EditorModeIssue?: string;
  /**
   * Phase A（default off）：`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` 生效模式
   * （缺省/非法回落 off）。仅 enforce 且既有 v2 写门放行时，值弹层/内联编辑
   * 才启用表达式输入与 `ƒ` 显示；off 时既有行为逐字不变。本 hook 实例恒
   * 提供；可选声明仅为既有外部 fake/结构子集兼容（消费方按 `?? 'off'` 读取）。
   */
  sketchV2DimensionExpressionMode?: SketchV2DimensionExpressionMode;
  /** 非法开关值的可见稳定诊断（code @ path）；合法/缺省 undefined。 */
  sketchV2DimensionExpressionModeIssue?: string;
  /**
   * Phase B（default off）：`VITE_SKETCH_V2_DRIVEN_DIMENSIONS` 生效模式
   * （缺省/非法回落 off）。仅 enforce 时尺寸标签右键提供 driving↔driven
   * 切换，driven 标签显示 solved（有匹配输出）或 nominal + 参考标记。
   * 写仍要求既有 v2 写门（editor=enforce + v2 mode≠off）。
   */
  sketchV2DrivenDimensionMode?: SketchV2DrivenDimensionMode;
  /** 非法开关值的可见稳定诊断（code @ path）；合法/缺省 undefined。 */
  sketchV2DrivenDimensionModeIssue?: string;
  /**
   * R-SKETCH-16（default off）：活动 v2 设计的 driven 尺寸 solved 输出
   * （`getSketchV2Output` 严格 ready 结果，宿主按 design head 读取/缓存）。
   *
   * 仅当 `VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce` +
   * `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_OUTPUT_UI=enforce` +
   * 活动严格 v2 设计且设计含 driven 尺寸时才读取（无 driven 尺寸/任一开关
   * off → 恒 undefined，零新 RPC）。一次 design head 最多一次请求；同 head
   * 复用；unavailable/under/stale/传输失败 → undefined（显示层回退
   * nominal + `(ref)`，静默不弹窗、不重试）。
   *
   * 只读：零写、零 solve、零输出生成触发；pin/validity 的最终校验仍在
   * `buildSketchV2Dimensions`（这里不复制第二套判定）。
   */
  v2DrivenSolvedOutput?: SketchV2OutputReadReady;
  /**
   * enforce 成功后合并的 draftKey→stableId 表（当前活动草图内累积；切草图即清）。
   * draftKey 不持久、不跨批次；stableId 只来自服务端 idMap。
   */
  v2IdMap?: ReadonlyMap<string, SketchEditIdMapEntryV2>;
  /**
   * 唯一 v2 草图写入口：构建并严格校验 `applySketchEdit` 批次。
   * - off → `web-sketch-v2-editor/editor-off`，零发送；
   * - 无 v2 设计 → `web-sketch-v2-editor/design-not-v2`，零发送（绝不回退
   *   legacy updateSketch）；
   * - shadow → 构建/校验并返回 `preview`，零发送（zero write）；
   * - enforce → 一次 RPC；成功合并 idMap、前进三基点并刷新设计读面。
   * 不提供 drag；空批次以 shared `rpc-v2/invalid-envelope` 拒收（不静默 no-op）。
   */
  applyV2Edit(input: SketchV2EditInput): Promise<SketchV2EditOutcome>;
  /** 重取活动草图现场解算。 */
  refresh(): Promise<void>;
}

export interface UseSketchSystemOptions {
  /** 读面就绪门（P2.4 F5）：false 时零 getSketch 且清活动草图——scope 解析前
   *  绝不发 legacy 读面；缺省 true（既有调用/测试语义）。 */
  readEnabled?: boolean;
  /** B/A 裁决（P2.4 F6）：'A' 恒省略 scope（忽略手工 ?model=）。 */
  scopeMode?: DocumentMode;
}

export function useSketchSystem(
  connection: BriefcaseConnection | undefined,
  fs: UseFeatureSystem | undefined,
  opts?: UseSketchSystemOptions,
): UseSketchSystem {
  const connectionKey = connection?.key;
  const readEnabled = opts?.readEnabled ?? true;
  // B-model v1.17：活动 Part Studio id（文档路由 `?model=`）——getSketch 可选 scope。
  // 缺省（legacy 路由）不传参数（旧调用 arity/后端 legacy 读面逐字不变）。
  // P2.4 F6：A 模式恒省略（手工 ?model= 不进入 legacy 读）。
  const urlModelId = useWorkspaceRef()?.modelId;
  const partStudioId = opts?.scopeMode === 'A' ? undefined : urlModelId;
  // 活动身份源=store 草图切片（SketchDialog enterSketch 真 id / exitSketch 归零）。
  const activeSketchId = usePartStudioStore((s) => s.sketch.activeSketchId);

  // D-2026-12-08-06 / ADR-MAP-21 §10：default-off 三态；非法值 fail-closed 到 off。
  // 渲染期解析（构建期 env；测试 vi.stubEnv 注入后需重渲染）。
  const sketchV2ModeResolution = resolveSketchV2Mode();
  const sketchV2Mode = sketchV2ModeResolution.mode;
  const sketchV2ModeIssue = sketchV2ModeResolution.issue === undefined
    ? undefined
    : formatSketchV2Issue(sketchV2ModeResolution.issue);

  // D-2026-12-08-06 / ADR-MAP-21 §10：编辑器写开关（独立于只读 mode）。
  // 缺省/非法 = off；只读 VITE_SKETCH_V2_MODE 行为不因编辑器开关改变。
  const sketchV2EditorResolution = resolveSketchV2EditorMode();
  const sketchV2EditorMode = sketchV2EditorResolution.mode;
  const sketchV2EditorModeIssue = sketchV2EditorResolution.issue === undefined
    ? undefined
    : formatSketchV2EditorIssue(sketchV2EditorResolution.issue);

  // Phase A（default off）：尺寸表达式开关——与 v2 编辑器写门叠加使用，
  // 不新增第二套 v2 写入门；off 时零行为变化。
  const sketchV2DimensionExpressionResolution = resolveSketchV2DimensionExpressionMode();
  const sketchV2DimensionExpressionMode = sketchV2DimensionExpressionResolution.mode;
  const sketchV2DimensionExpressionModeIssue =
    sketchV2DimensionExpressionResolution.issue === undefined
      ? undefined
      : formatSketchV2DimensionExpressionIssue(sketchV2DimensionExpressionResolution.issue);

  // Phase B（default off）：driven 尺寸切换/显示开关——与表达式开关正交，
  // 只控制 UI 可达性与显示标记；写门仍是 VITE_SKETCH_V2_EDITOR + v2 mode。
  const sketchV2DrivenDimensionResolution = resolveSketchV2DrivenDimensionMode();
  const sketchV2DrivenDimensionMode = sketchV2DrivenDimensionResolution.mode;
  const sketchV2DrivenDimensionModeIssue =
    sketchV2DrivenDimensionResolution.issue === undefined
      ? undefined
      : formatSketchV2DrivenDimensionIssue(sketchV2DrivenDimensionResolution.issue);

  // R-SKETCH-16（default off）：solved 输出读取复用既有
  // `VITE_SKETCH_V2_OUTPUT_UI` 读面门（不新增第二门控）；off/非法 = 不读取。
  const sketchV2OutputUiMode = resolveSketchV2OutputUiMode().mode;

  const [activeSketch, setActiveSketch] = useState<SketchDto | undefined>(undefined);
  const [projection, setProjection] = useState<SketchProjectionStatusDto | undefined>(undefined);
  const [v2, setV2] = useState<SketchIdentityView | undefined>(undefined);
  const [v2Design, setV2Design] = useState<SketchV2DesignView | undefined>(undefined);
  const [v2DesignError, setV2DesignError] = useState<string | undefined>(undefined);
  // R-SKETCH-16：driven solved 输出（只读；门/缓存语义见接口注记）。
  const [v2DrivenSolvedOutput, setV2DrivenSolvedOutput] =
    useState<SketchV2OutputReadReady | undefined>(undefined);
  const drivenSolvedOutputCacheRef = useRef<DrivenSolvedOutputCache>({
    entries: new Map(),
    inflight: new Map(),
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  // R2-WEB（review2 P1）：读面写门（fail-closed）。与 UI 状态并行的同步快照
  // ——工具在 React 提交之外调用 applyUpdate，必须读到与最近一次 refresh 同源
  // 的「已拒绝/未就绪」事实，不能依赖渲染后的 activeSketch/error。
  const [readBlockedReason, setReadBlockedReason] = useState<string | undefined>(undefined);
  const readStateRef = useRef<{
    sketchId: string;
    sketch?: SketchDto;
    blockedReason?: string;
  } | undefined>(undefined);

  // v2 编辑器同步快照：applyV2Edit 在 React 提交之外调用，必须读到与最近一次
  // refresh 同源的 v2 设计 head（三基点）与已合并 idMap。
  const v2DesignRef = useRef<SketchV2DesignView | undefined>(undefined);
  const v2IdMapStateRef = useRef<{
    readonly sketchId: string;
    readonly map: ReadonlyMap<string, SketchEditIdMapEntryV2>;
  } | undefined>(undefined);
  const [v2IdMap, setV2IdMap] = useState<ReadonlyMap<string, SketchEditIdMapEntryV2> | undefined>(undefined);

  // 活动身份代际：身份切换/换连接时 +1——迟到的 getSketch 解析发现自己代数
  // 过期即丢弃，防止覆写更新后的身份（stale-clobber 竞态，M3-b 同款）。
  const activeEpochRef = useRef(0);
  // refresh 回调身份只随 connectionKey 变化；活动身份经 getState 现场取
  //（避免「setActiveSketch → refresh 重建 → effect 重跑」取数环，M3-b 注记口径）。
  const readActiveId = useCallback(() => usePartStudioStore.getState().sketch.activeSketchId, []);

  const refresh = useCallback(async () => {
    const epoch = ++activeEpochRef.current;
    // P2.4 F5：scope 解析完成前不得发 getSketch（尤其 legacy 读面）——清空活动
    // 草图身份呈现，等待 readEnabled 翻真后由 effect 补读。
    if (!readEnabled) {
      setActiveSketch(undefined);
      setProjection(undefined);
      setV2(undefined);
      v2DesignRef.current = undefined;
      setV2Design(undefined);
      setV2DesignError(undefined);
      setV2DrivenSolvedOutput(undefined);
      setError(undefined);
      setReadBlockedReason(undefined);
      readStateRef.current = undefined;
      setLoading(false);
      return;
    }
    const activeId = readActiveId();
    if (!connectionKey || !activeId) {
      setActiveSketch(undefined);
      setProjection(undefined);
      setV2(undefined);
      v2DesignRef.current = undefined;
      setV2Design(undefined);
      setV2DesignError(undefined);
      setV2DrivenSolvedOutput(undefined);
      setError(undefined);
      setReadBlockedReason(undefined);
      readStateRef.current = undefined;
      return;
    }
    setLoading(true);
    try {
      const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];

      /**
       * R-SKETCH-16（default off）：driven 尺寸 solved 输出的**只读**读取。
       * 只有驱动门/编辑器门/output 读面门全 enforce 且设计含 driven 尺寸时
       * 调用方才会进入这里；一次 design head 最多一次 RPC（在途共享 + 失败
       * 记忆）。只读：不写模型、不触发 solve、不生成输出——后端 handler 只
       * 消费已有 stored output，无 output 时返回稳定 unavailable。
       */
      const readDrivenSolvedOutput = async (
        cacheKey: string,
        address: string,
      ): Promise<SketchV2OutputReadReady | undefined> => {
        const cache = drivenSolvedOutputCacheRef.current;
        const cached = cache.entries.get(cacheKey);
        if (cached !== undefined) return cached.kind === 'ready' ? cached.output : undefined;
        let inflight = cache.inflight.get(cacheKey);
        if (inflight === undefined) {
          const created: Promise<DrivenSolvedOutputOutcome> = (async () => {
            try {
              const raw = await LubanFeatureRpcInterface.getClient().getSketchV2Output(
                connectionKey,
                address,
                ...scopeArgs,
              );
              const parsed = parseSketchV2OutputRead(raw, `sketchV2Output:${address}`);
              return parsed.kind === 'ready'
                ? { kind: 'ready' as const, output: parsed.result }
                : { kind: 'unavailable' as const };
            } catch {
              // 传输失败/意外解析错误：显示层回退 nominal + `(ref)`（静默、
              // 零弹窗）；结果按 head 记忆，同一修订不重试（无重试风暴）。
              return { kind: 'error' as const };
            }
          })();
          inflight = created;
          cache.inflight.set(cacheKey, created);
          void created.finally(() => {
            if (cache.inflight.get(cacheKey) === created) cache.inflight.delete(cacheKey);
          });
        }
        const outcome = await inflight;
        cache.entries.set(cacheKey, outcome);
        if (cache.entries.size > DRIVEN_SOLVED_OUTPUT_CACHE_LIMIT) {
          const oldest = cache.entries.keys().next().value;
          if (oldest !== undefined && oldest !== cacheKey) cache.entries.delete(oldest);
        }
        return outcome.kind === 'ready' ? outcome.output : undefined;
      };

      // D-2026-12-08-06 / ADR-MAP-21 §10：off 与既有 legacy 读面逐字一致——
      // 不探测 v2 设计、不发任何新 RPC。
      if (sketchV2Mode === 'off') {
        // v2-only 显示输出不得跨模式/跨身份残留。
        setV2DrivenSolvedOutput(undefined);
        const sketch = await LubanFeatureRpcInterface.getClient().getSketch(connectionKey, activeId, ...scopeArgs);
        // 迟写丢弃：await 期间身份已切换/退出草图/换连接 → 不得覆写新态。
        if (activeEpochRef.current !== epoch) return;
        // legacy：草图不存在 = 无读面（不是 v2 非法）。
        if (sketch === undefined) {
          setActiveSketch(undefined);
          setProjection(undefined);
          setV2(undefined);
          v2DesignRef.current = undefined;
          setV2Design(undefined);
          setV2DesignError(undefined);
          setError(undefined);
          setReadBlockedReason(undefined);
          // activeId 存在但读面无草图 → 写路径必须 fail-closed（无 base 可合并，
          // wholesale updateSketch 会清空草图）。
          readStateRef.current = { sketchId: activeId };
          return;
        }
        // R2-WEB：v2 字段在场但非法 → 拒绝该读面，不消费 legacy 坐标/面域。
        const identity = readSketchIdentity(sketch, `sketch:${activeId}`);
        if (identity.kind === 'invalid') {
          const message = identity.issue === undefined
            ? 'rpc-v2/invalid-envelope'
            : formatRpcV2Issue(identity.issue);
          setActiveSketch(undefined);
          setProjection(undefined);
          setV2(identity);
          v2DesignRef.current = undefined;
          setV2Design(undefined);
          setV2DesignError(undefined);
          setError(message);
          setReadBlockedReason(message);
          readStateRef.current = { sketchId: activeId, blockedReason: message };
          return;
        }
        setActiveSketch(sketch);
        setProjection(sketch?.projection);
        setV2(identity);
        v2DesignRef.current = undefined;
        setV2Design(undefined);
        setV2DrivenSolvedOutput(undefined);
        setV2DesignError(undefined);
        setError(undefined);
        setReadBlockedReason(undefined);
        readStateRef.current = { sketchId: activeId, sketch };
        return;
      }

      // V2-B01 S0（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：shadow/enforce 下 v2
      // 设计读**独立尝试**，不再以 legacy `getSketch` 成功为前提；两者并行。
      // 传输失败（backend disabled/unavailable/方法未接线）也按设计读面失败处理。
      const designPromise = (async (): Promise<SketchV2DesignReadOutcome> => {
        try {
          const raw = await LubanFeatureRpcInterface.getClient().getSketchDesign(
            connectionKey,
            activeId,
            ...scopeArgs,
          );
          return parseSketchDesignReadV2(raw, `sketchDesign:${activeId}`);
        } catch (err) {
          return {
            kind: 'invalid',
            issue: {
              code: 'web-sketch-v2/design-read-failed',
              path: `sketchDesign:${activeId}`,
              message: err instanceof Error ? err.message : String(err),
            },
          };
        }
      })();

      let sketch: SketchDto | undefined;
      let sketchReadError: unknown;
      try {
        sketch = await LubanFeatureRpcInterface.getClient().getSketch(connectionKey, activeId, ...scopeArgs);
      } catch (err) {
        sketchReadError = err;
      }
      if (activeEpochRef.current !== epoch) return;
      const outcome = await designPromise;
      if (activeEpochRef.current !== epoch) return;

      const identity = sketch === undefined
        ? undefined
        : readSketchIdentity(sketch, `sketch:${activeId}`);
      const v2Summary = identity?.kind === 'v2';

      if (outcome.kind === 'ready') {
        // V2-B01：v2 ready 时**不发布** legacy `activeSketch`/`projection`——
        // v1 picker/annotations/dimension editor 因结构缺省自然不挂载；legacy
        // 写路径按门禁 fail-closed（web 无 v2 写面）。
        const gate = evaluateSketchV2LegacyWriteGate({
          mode: sketchV2Mode,
          sketchId: activeId,
          v2Summary,
          designReady: true,
        });
        const blocked = gate.kind === 'blocked'
          ? formatSketchV2Issue(gate.issue)
          : formatSketchV2Issue(sketchV2LegacyWriteBlockedIssue(activeId));
        setActiveSketch(undefined);
        setProjection(undefined);
        setV2(identity);
        v2DesignRef.current = {
          design: outcome.design,
          summary: outcome.summary,
          activeSketchId: activeId,
        };
        setV2Design({
          design: outcome.design,
          summary: outcome.summary,
          activeSketchId: activeId,
        });
        setV2DesignError(undefined);
        setError(undefined);
        setReadBlockedReason(blocked);
        // 无 legacy base：v2 写只能经 applyV2Edit（本切片 zero write）。
        readStateRef.current = { sketchId: activeId, blockedReason: blocked };

        // R-SKETCH-16（default off）：driven solved 输出读取。门序：
        //   driven=enforce（既有 driven 显示门）+ editor=enforce（既有 v2
        //   编辑器/显示门）+ VITE_SKETCH_V2_OUTPUT_UI=enforce（既有输出读面
        //   门，不新增第二门控）+ 活动严格 v2 设计 + 设计确实含 driven 尺寸。
        // 任一不满足 → 清空且零新 RPC（off/v1/无 driven 行为逐字不变）。
        const drivenSolvedOutputEligible = sketchV2DrivenDimensionMode === 'enforce'
          && sketchV2EditorMode === 'enforce'
          && sketchV2OutputUiMode === 'enforce';
        if (!drivenSolvedOutputEligible || !designHasDrivenDimensions(outcome.design)) {
          setV2DrivenSolvedOutput(undefined);
          return;
        }
        const solvedOutputKey = drivenSolvedOutputCacheKey(connectionKey, activeId, outcome.design);
        // 同 head 缓存命中 → 同步发布，避免每次 refresh（undo/提交）先闪 `(ref)`。
        const cachedSolvedOutput =
          drivenSolvedOutputCacheRef.current.entries.get(solvedOutputKey);
        setV2DrivenSolvedOutput(
          cachedSolvedOutput?.kind === 'ready' ? cachedSolvedOutput.output : undefined,
        );
        const solvedOutput = await readDrivenSolvedOutput(solvedOutputKey, activeId);
        if (activeEpochRef.current !== epoch) return;
        setV2DrivenSolvedOutput(solvedOutput);
        return;
      }

      const designIssue = formatSketchV2Issue(outcome.issue);

      // legacy 读面本身失败（异常）：按现有错误面 fail-closed；v2 设计诊断保留。
      if (sketchReadError !== undefined) {
        const message = sketchReadError instanceof Error
          ? sketchReadError.message
          : String(sketchReadError);
        setActiveSketch(undefined);
        setProjection(undefined);
        setV2(undefined);
        v2DesignRef.current = undefined;
        setV2Design(undefined);
        setV2DrivenSolvedOutput(undefined);
        setV2DesignError(designIssue);
        setError(message);
        setReadBlockedReason(message);
        readStateRef.current = { sketchId: activeId, blockedReason: message };
        return;
      }

      // 无 legacy 草图行：无读面；v2 设计失败（除预期 not-v2）作为可见诊断。
      if (sketch === undefined || identity === undefined) {
        setActiveSketch(undefined);
        setProjection(undefined);
        setV2(undefined);
        v2DesignRef.current = undefined;
        setV2Design(undefined);
        setV2DrivenSolvedOutput(undefined);
        setV2DesignError(
          outcome.kind === 'unavailable' && outcome.code === 'sketch/not-v2'
            ? undefined
            : designIssue,
        );
        setError(undefined);
        setReadBlockedReason(undefined);
        readStateRef.current = { sketchId: activeId };
        return;
      }

      if (identity.kind === 'invalid') {
        const message = identity.issue === undefined
          ? 'rpc-v2/invalid-envelope'
          : formatRpcV2Issue(identity.issue);
        setActiveSketch(undefined);
        setProjection(undefined);
        setV2(identity);
        v2DesignRef.current = undefined;
        setV2Design(undefined);
        setV2DrivenSolvedOutput(undefined);
        setV2DesignError(undefined);
        setError(message);
        setReadBlockedReason(message);
        readStateRef.current = { sketchId: activeId, blockedReason: message };
        return;
      }

      if (identity.kind === 'v2') {
        // v2 设计不可用/非法：no legacy fallback——拒绝 legacy 读面并零写。
        setActiveSketch(undefined);
        setProjection(undefined);
        setV2(identity);
        v2DesignRef.current = undefined;
        setV2Design(undefined);
        setV2DrivenSolvedOutput(undefined);
        setV2DesignError(designIssue);
        setError(designIssue);
        setReadBlockedReason(designIssue);
        readStateRef.current = { sketchId: activeId, blockedReason: designIssue };
        return;
      }

      // legacy 草图：读/写路径不受影响；除预期 `sketch/not-v2` 外的 backend
      // 不可用码作为 v2 消费诊断可见（不误判为 v2 设计、不新增禁写）。
      setActiveSketch(sketch);
      setProjection(sketch.projection);
      setV2(identity);
      v2DesignRef.current = undefined;
      setV2Design(undefined);
      setV2DrivenSolvedOutput(undefined);
      setV2DesignError(
        outcome.kind === 'unavailable' && outcome.code === 'sketch/not-v2'
          ? undefined
          : designIssue,
      );
      setError(undefined);
      setReadBlockedReason(undefined);
      readStateRef.current = { sketchId: activeId, sketch };
    } catch (err) {
      if (activeEpochRef.current === epoch) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        setProjection(undefined);
        setV2(undefined);
        v2DesignRef.current = undefined;
        setV2Design(undefined);
        setV2DrivenSolvedOutput(undefined);
        setV2DesignError(undefined);
        setReadBlockedReason(message);
        readStateRef.current = { sketchId: activeId, blockedReason: message };
      }
    } finally {
      if (activeEpochRef.current === epoch) setLoading(false);
    }
  }, [
    connectionKey,
    readActiveId,
    partStudioId,
    readEnabled,
    sketchV2Mode,
    sketchV2EditorMode,
    sketchV2DrivenDimensionMode,
    sketchV2OutputUiMode,
  ]);

  // 身份/连接切换加载（身份归零=退出草图 → 清活动草图；代际推进防迟写覆写）
  useEffect(() => {
    void refresh();
  }, [refresh, activeSketchId]);

  // v2 编辑器 idMap 只在当前活动草图内有效：切草图/退出草图即清（draftKey 不跨批次）。
  useEffect(() => {
    const state = v2IdMapStateRef.current;
    if (state === undefined) return;
    if (activeSketchId !== state.sketchId) {
      v2IdMapStateRef.current = undefined;
      setV2IdMap(undefined);
    }
  }, [activeSketchId]);

  // 外部提交（其他编辑通道/外部 changeset）与撤销/重做 → 刷新读面。
  // undo/redo 反转事务不发 onCommitted（TxnManager 只 notifyAfterUndoRedo），
  // 不订会把拖拽/编辑后的旧坐标留在编辑态显示（ADR-0018 S1c）。
  useEffect(() => {
    if (!connection) return;
    const listener = () => {
      void refresh();
    };
    connection.txns.onCommitted.addListener(listener);
    // 可选链：单测假连接可能只实现 onCommitted（真 BriefcaseTxns 恒有该事件）。
    connection.txns.onAfterUndoRedo?.addListener(listener);
    return () => {
      connection.txns.onCommitted.removeListener(listener);
      connection.txns.onAfterUndoRedo?.removeListener(listener);
    };
  }, [connection, refresh]);

  /**
   * D-2026-12-08-06 / ADR-MAP-21 §10：唯一 v2 编辑器写入口。
   * off/无 v2 设计 → 稳定码 + 零发送；批次经 shared 严格解析后交给
   * `commitSketchV2Edit`（shadow 零写，enforce 一次 RPC）；成功合并 idMap、
   * 前进三基点并刷新设计读面。不写 legacy updateSketch/BIS/params。
   */
  const applyV2Edit = useCallback(
    async (input: SketchV2EditInput): Promise<SketchV2EditOutcome> => {
      if (sketchV2EditorMode === 'off') {
        const outcome = sketchV2EditorFailure(
          'web-sketch-v2-editor/editor-off',
          'VITE_SKETCH_V2_EDITOR',
          'sketch v2 edits are disabled (VITE_SKETCH_V2_EDITOR=off)',
        );
        setError(formatSketchV2EditorIssue({
          code: outcome.code,
          path: outcome.path ?? 'VITE_SKETCH_V2_EDITOR',
          message: outcome.error,
        }));
        return outcome;
      }

      const activeId = readActiveId();
      const designView = v2DesignRef.current;
      // 活动身份对齐用 view.activeSketchId（store 草图元素 id，B01 显示身份），
      // **不能**用 design.sketchId：后者是 canonical 持久设计 id（lbid_），与
      // 树行元素 id（0x…）天然不同——按 design.sketchId 比较会让真实 v2 行的
      // 每次 applyV2Edit 都 fail-closed 为 design-not-v2（C13-W1 真栈实测）。
      // view 缺 activeSketchId 仍 fail-closed；RPC 寻址/idMap 语义不变。
      if (
        !activeId
        || designView === undefined
        || designView.activeSketchId === undefined
        || designView.activeSketchId !== activeId
      ) {
        const outcome = sketchV2EditorFailure(
          'web-sketch-v2-editor/design-not-v2',
          `sketch:${activeId ?? 'none'}`,
          'no v2 design is loaded for the active sketch; v2 rows never fall back to legacy updateSketch',
        );
        setError(formatSketchV2EditorIssue({
          code: outcome.code,
          path: outcome.path ?? `sketch:${activeId ?? 'none'}`,
          message: outcome.error,
        }));
        return outcome;
      }

      let request: SketchEditRequestV2;
      try {
        if (typeof input === 'function') {
          const builder = createSketchEditBatch(designView.design);
          input(builder);
          request = builder.build();
        } else {
          request = buildSketchEditRequestV2(sketchEditBatchPinsFromDesign(designView.design), input);
        }
      } catch (err) {
        if (err instanceof RpcV2FieldError) {
          const outcome: SketchV2EditOutcome = {
            ok: false,
            code: err.code,
            error: err.message,
            path: err.path,
          };
          setError(formatSketchV2EditorIssue({ code: err.code, path: err.path, message: err.message }));
          return outcome;
        }
        throw err;
      }

      const outcome = await commitSketchV2Edit({
        mode: sketchV2EditorMode,
        design: designView.design,
        request,
        idMap: v2IdMapStateRef.current?.map,
        send: fs === undefined ? undefined : (req) => fs.applySketchEdit(req),
      });

      if (!outcome.ok) {
        setError(formatSketchV2EditorIssue({
          code: outcome.code,
          path: outcome.path ?? 'applySketchEdit',
          message: outcome.error,
        }));
        return outcome;
      }

      // idMap 合并：draftKey 只在当前草图/批次内有效；stableId 只来自服务端。
      v2IdMapStateRef.current = { sketchId: designView.design.sketchId, map: outcome.mergedIdMap };
      setV2IdMap(outcome.mergedIdMap);
      // 立即前进三基点：refresh 落定前不得用旧 base 重发（旧 base 不复活）。
      v2DesignRef.current = {
        ...designView,
        design: {
          ...designView.design,
          sketchRevision: outcome.sketchRevision,
          designHash: outcome.designHash,
          journalSeq: outcome.journalSeq,
        },
      };
      setError(undefined);
      await refresh();
      // C2-W04：工具在提交成功后需要按稳定 entityId 定位新建实体的顶点身份
      // （链式共享端点）。`refresh` 同步推进内部 ref；返回最新设计视图，
      // 避免工具依赖 React 渲染时序读取 `v2Design`。读面刷新失败时为 undefined
      // （调用方必须 fail-closed，不得按坐标猜测顶点）。
      const refreshedDesignView = v2DesignRef.current;
      return refreshedDesignView === undefined ? outcome : { ...outcome, designView: refreshedDesignView };
    },
    [fs, readActiveId, refresh, sketchV2EditorMode],
  );

  const applyUpdate = useCallback(
    async (
      entities: SketchEntityDto[],
      constraints: SketchConstraintDto[],
      externalRefs?: SketchExternalReferenceDto[],
    ): Promise<FeatureOpResult> => {
      if (!fs) return { ok: false, error: i18next.t('partStudio.sketch.system.featureSystemNotReady') };
      const activeId = readActiveId();
      if (!activeId) return { ok: false, error: i18next.t('partStudio.sketch.system.notOpen') };
      // R2-WEB（review2 P1）：读面被拒绝/读取失败/尚无成功读面 → 零写。工具
      // （SketchCreateTool/Pierce/尺寸内联等）调用方传的是空 base 或旧拾取集，
      // 放行 wholesale updateSketch 会把草图清空/覆盖——必须 fail-closed。
      const readState = readStateRef.current;
      if (readState?.sketchId !== activeId || readState.sketch === undefined) {
        const message = readState?.blockedReason
          ?? i18next.t('partStudio.sketch.system.readBlocked')
          ?? 'sketch read blocked';
        setError(message);
        return { ok: false, error: message };
      }
      // v1.85（S1）：未显式传入时保留活动草图引用表（旧无引用草图仍省略键，
      // payload 与 1.84 逐字一致——后端 omission guard 只在库内引用非空时生效）。
      const active = readState.sketch;
      const preserved = active.externalRefs;
      const refs = externalRefs ?? (preserved !== undefined && preserved.length > 0 ? preserved : undefined);
      let result: FeatureOpResult;
      try {
        result = await fs.applyOp({
          kind: 'updateSketch',
          sketchId: activeId,
          entities,
          constraints,
          ...(refs === undefined ? {} : { externalRefs: refs }),
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        return { ok: false, error: message };
      }
      if (!result.ok) {
        setError(result.error);
        return result;
      }
      await refresh();
      return result;
    },
    [fs, refresh, readActiveId],
  );

  const applyConstraintValue = useCallback(
    async (constraintId: number, value: number): Promise<FeatureOpResult> => {
      if (!fs) return { ok: false, error: i18next.t('partStudio.sketch.system.featureSystemNotReady') };
      const activeId = readActiveId();
      if (!activeId) return { ok: false, error: i18next.t('partStudio.sketch.system.notOpen') };
      // R2-WEB（review2 P1）：与 applyUpdate 同一读面写门（零写）。
      const readState = readStateRef.current;
      if (readState?.sketchId !== activeId || readState.sketch === undefined) {
        const message = readState?.blockedReason
          ?? i18next.t('partStudio.sketch.system.readBlocked')
          ?? 'sketch read blocked';
        setError(message);
        return { ok: false, error: message };
      }
      let result: FeatureOpResult;
      try {
        result = await fs.applyOp({ kind: 'updateSketchConstraint', sketchId: activeId, constraintId, value });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        return { ok: false, error: message };
      }
      if (!result.ok) {
        setError(result.error);
        return result;
      }
      await refresh();
      return result;
    },
    [fs, refresh, readActiveId],
  );

  return {
    activeSketch,
    connection: connection ?? undefined,
    bodies: fs?.bodies,
    loading,
    error,
    readBlockedReason,
    projection,
    v2,
    sketchV2Mode,
    ...(sketchV2ModeIssue === undefined ? {} : { sketchV2ModeIssue }),
    ...(v2Design === undefined ? {} : { v2Design }),
    ...(v2DesignError === undefined ? {} : { v2DesignError }),
    sketchV2EditorMode,
    ...(sketchV2EditorModeIssue === undefined ? {} : { sketchV2EditorModeIssue }),
    sketchV2DimensionExpressionMode,
    ...(sketchV2DimensionExpressionModeIssue === undefined
      ? {}
      : { sketchV2DimensionExpressionModeIssue }),
    sketchV2DrivenDimensionMode,
    ...(sketchV2DrivenDimensionModeIssue === undefined
      ? {}
      : { sketchV2DrivenDimensionModeIssue }),
    ...(v2DrivenSolvedOutput === undefined ? {} : { v2DrivenSolvedOutput }),
    ...(v2IdMap === undefined ? {} : { v2IdMap }),
    applyV2Edit,
    applyUpdate,
    applyConstraintValue,
    refresh,
  };
}

// ---------------------------------------------------------------------------
// 模块级 accessor（tools.run 无参启动的依赖注入通道——见文件头注记）
// ---------------------------------------------------------------------------

let currentSketchSystem: UseSketchSystem | undefined;

/** 宿主挂载时注册（PartStudioSession effect）；卸载传 undefined 注销。 */
export function registerSketchSystemAccessor(instance: UseSketchSystem | undefined): void {
  currentSketchSystem = instance;
}

/** 工具运行期取当前草图系统实例；未注册（宿主未挂载/已卸载）返回 undefined。 */
export function getSketchSystem(): UseSketchSystem | undefined {
  return currentSketchSystem;
}
