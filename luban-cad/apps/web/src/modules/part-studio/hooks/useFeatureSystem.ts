/**
 * Copyright (c) LubanCAD. All rights reserved.
 *
 * useFeatureSystem（web M4 Task 5）：特征系统中枢 hook——旧应用
 * `apps/web/features/editor/hooks/useFeatureSystem.ts`（M3-a 权威源）**子集
 * 忠实移植**：特征树读取 + 写租约生命周期 + op 提交 + 事务后自动刷新。
 * 消费方：PartStudioSession 内层挂载（connection prop 所在层；T6 拉伸闭环
 * 的数据中枢——FeatureTree 真数据 + FeatureDialog 提交面）。
 *
 * 移植语义（与旧实现一致）：
 * - `enabled` 默认 `!!connection && !connection.isReadonly`，调用方可用
 *   `opts.enabled` 覆盖（editability 由调用者裁决，hook 只按裁决结果动作）；
 * - 写租约：enabled 时 acquire，10s 间隔 renew，unmount/失能 release。
 *   租约被拒 → `leaseOk:false`，UI 降级只读，但读树不被阻断；
 * - 读树用 `connection.key`；`connection.txns.onCommitted` **与
 *   `onAfterUndoRedo` 同订**触发 refresh（M5-T1 D-T9-6：反转事务不发
 *   onCommitted——M4 终审 MS 日志实证，undo/redo 后树不刷新；双订口径照
 *   官方 ModelChangeMonitor，vendored BriefcaseConnection.ts:124-128——
 *   onCommitted 与 onAfterUndoRedo 并列 addListener）；
 * - B6 M-A3.2a body 读面：每次 refresh 并行调 `getBodies(connection.key)`，与树
 *   同一刷新时机（onCommitted/onAfterUndoRedo/applyOp 成功/手动 refresh）——
 *   消费方（零件段/目标 body 选择器）不另开第二数据通道。两路错误隔离（body
 *   读面失败不拖住树）；`bodiesLoaded` 标记当前连接是否成功读到过读面（false=
 *   消费方回退 legacy 物理元素查询，仅 MS<1.15/读面故障时可达）。
 * - applyOp 租约自愈（2026-10-11）：前页/重载残留的陈旧租约要等服务端
 *   WriteLease 30s TTL 自然过期，而 op 是一次性派发——落在陈旧窗口内即被拒
 *   且无人重放。op 前显式重取（同 sessionId 幂等刷新 TTL），未得手则有限
 *   重试（2s 一跳、35s 预算封顶）直至陈旧租约自然过期；真实并发持有者
 *  （活页 10s renew 永不过期）在预算耗尽后照常拿到 holder 报错。
 *   成功后自动 refresh；失败仅返回错误结果不刷新；
 * - refresh 纪元守卫（M5-T1 T5-①）：慢响应晚到按序号丢弃——`refreshSeqRef`
 *   自增比对（照抄 useUndoRedo.ts:69,76 的 querySeqRef 模式），晚到的旧树
 *   不得覆盖新树/翻回 loading，过期请求的失败亦不得覆盖新态；
 * - 特征级超时兜底（M5-T1，清偿 T5 评审 Minor-4 挂账）：rpc-over-ipc 悬挂
 *   零反馈的根治——getFeatureTree / applyFeatureOp（op 路的 acquireWriteLease
 *   一并）套 `FEATURE_OP_TIMEOUT_MS`（15s，参照旧应用 RESOLVE_*_TIMEOUT_MS
 *   口径）Promise 超时竞速；超时 reject 经既有 error 通道呈现（树错误行/
 *   对话框就地 Alert），不再永久 busy。
 * - 只读写门禁（M5 发布窗，B2 插桩定位的前端根因）：`connection.isReadonly`
 *   时 applyOp **前置拒收**（i18n 只读错误，不发起 acquireWriteLease）——
 *   只读 briefcase（hub 权限缺陷致 E2E Seed 仅 webview → M5-T3 正确地 readonly
 *   开连接）下放行写 op 会卡进租约获取等待环（服务端租约表不校验 readonly，
 *   双会话互相持租约 → 35s 预算耗尽，aria-busy 40-65s）。UI 层门在
 *   FeatureDialog（宿主下传 canEdit，✓ 禁用）；此处是 hook 层防御纵深，
 *   防未来新调用点绕过 UI 门。
 * - 树/错误/租约布尔为 hook 本地 state（服务端态禁拷贝进 zustand——spec §3）。
 * - **B-model P2.4（P2.2 审查 Important）**：sessionId 与写租约生命周期不再由本
 *   hook 私有持有，改为消费 `useEditorSession` 的共享会话（`session.sessionId` /
 *   `session.iModelKey` / `session.leaseOk` / `session.acquire`）——与
 *   `usePartStudios`（注册表写方法）和默认 scope 的 pre-editor create 共用同一
 *   id + 同一库键；本 hook 自建第二会话会踩服务端租约竞争（单挂载铁律的延续）。
 * - **读面就绪门（P2.4）**：`opts.readEnabled=false` 时 refresh 不发任何 RPC
 *   （B 文档 scope 解析前不得先读 legacy 树）；解析完成置真后自动补读。
 *
 * **显式延后项（特征对话框增强 backlog，勿在本版补齐）**：
 * previewOp / resolveEdgeRef / resolveFaceRef / formModel——本版 extrude 走
 * `params: { profile: [], distance }` 直提交（shared opDsl 语义「空 profile=
 * 拉伸基体」）；拾取寻址与预览回 T6+ 特征对话框增强单裁。
 *
 * 与旧实现的差异（诚实登记，勿静默）：
 *  - 上列延后面（旧接口五成员不随迁）；
 *  - M5-T1 新增面（旧源没有）：onAfterUndoRedo 双订、refresh 纪元守卫、
 *    特征级超时兜底（均 web M4 冒烟暴露的呈现链缺口，终审给定案）；
 *  - i18n：旧源引 `shared/i18n` 的 editor ns；web 词桶挂默认 translation
 *    ns（`partStudio.featureSystem.*`，见 @common/i18n），经 i18next 单例直取
 *   （AppProviders 首帧 initI18n 门 + 测试 setup 兜底，回调内取词不吃闭包旧语）。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import i18next from 'i18next';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import {
  type BodyInfo,
  type CreateSketchV2RequestV1,
  type CreateSketchV2ResultV1,
  type DeleteSketchV2RequestV1,
  type DeleteSketchV2ResultV1,
  type FeatureOp,
  type FeatureOpGroupResult,
  type FeatureOpResult,
  type FeatureTreeEntry,
  type PreviewResult,
  type RenameResult,
  type SketchEditRequestV2,
  type SketchEditResultV2,
  LubanFeatureRpcInterface,
} from '@luban-cad/shared';
import type { DocumentMode } from '@modules/documents';
import { useWorkspaceRef } from '@common/workspace/use-workspace-ref.js';
import {
  LEASE_OP_ACQUIRE_BUDGET_MS,
  LEASE_OP_ACQUIRE_RETRY_MS,
  type EditorSession,
} from './useEditorSession.js';
import { FEATURE_OP_TIMEOUT_MS, withOpTimeout } from './feature-rpc.js';
import { isLegacySketchDocument } from '../internal/sketch-v2-document-readonly.js';
import {
  currentRpcV2WriteMode,
  formatRpcV2WriteIssue,
  guardRpcV2PreviewOp,
  guardRpcV2WriteOp,
} from '../internal/rpc-v2-write-gate.js';

// 超时常量/包装为 P2.4 抽出的共享件；此处转出保持既有测试与消费方的导入面。
export { FEATURE_OP_TIMEOUT_MS };

/** useFeatureSystem 选项（P2.4：session 共享 + 读面就绪门）。 */
export interface UseFeatureSystemOptions {
  /**
   * 读面就绪门（P2.4）：false 时不发任何读 RPC（B 文档 scope 解析前不得先读
   * legacy 树）并清空上一读面（F8：damaged/recovery 不得展示旧 scope 内容）；
   * 缺省 true（A 模式/既有调用语义）。
   */
  readEnabled?: boolean;
  /**
   * B/A 裁决（P2.4 F6）：'A' 时恒省略 scope 实参（忽略手工 URL `?model=`）；
   * 'B' 时携带 URL scope；undefined（旧调用/测试）保持“URL 有则携带”旧语义。
   */
  scopeMode?: DocumentMode;
}

export interface UseFeatureSystem {
  tree: FeatureTreeEntry[];
  /** ADR-FT-08 S3：旧 v1 草图文档模型只读（树未就绪/失败时也 true = fail-closed）。 */
  legacyDocumentReadOnly: boolean;
  loading: boolean;
  error?: string;
  /**
   * B6 M-A3.2a：body 读面（getBodies 直通；含 consumed 的 active=false）。
   * 与树同一 refresh 通道（onCommitted/onAfterUndoRedo/applyOp 成功/手动 refresh），
   * 消费方按 active/authored 过滤（树/目标选择器）。刷新失败保留上一次成功值。
   */
  bodies: BodyInfo[];
  bodiesLoading: boolean;
  /** 当前连接是否已成功读到过 body 读面（false=读面不可用，消费方回退 legacy 物理查询）。 */
  bodiesLoaded: boolean;
  bodiesError?: string;
  leaseOk: boolean;
  refresh(): Promise<void>;
  /** 成功后自动 refresh；失败仅返回错误结果不刷新 */
  applyOp(op: FeatureOp): Promise<FeatureOpResult>;
  /**
   * C7 v1.86：同一用户命令的多个 FeatureOp 作为一个 native undo group 提交。
   * 与 applyOp 共用租约/只读门/超时/刷新通道；组内不 push。
   */
  applyOps(ops: FeatureOp[]): Promise<FeatureOpGroupResult>;
  /**
   * v1.21：预览 op（不落库）。fillet 首切片返回后端影子求值的真实几何
   * （`PreviewResult.preview`），前端经 TileRpc requestElementGraphics 显示。
   * 短租约预算（2s）——预览是交互态，不因陈旧租约卡 UI；失败只影响预览。
   */
  previewOp(op: FeatureOp): Promise<PreviewResult>;
  /**
   * v1.70（Onshape 树内联重命名）：只改特征/零件显示名（后端 jsonProperties），
   * 不动 params/几何；同一写租约 + scope 通道，成功后 refresh 树/body 读面。
   */
  renameFeature(featureId: string, name: string): Promise<RenameResult>;
  renameBody(bodyId: string, name: string): Promise<RenameResult>;
  /**
   * v1.89（D-2026-12-08-06 / ADR-MAP-21 §10；default-off）：有序 sketch v2
   * 编辑批次的传输入口。与 applyOp 共用只读门/写租约/超时通道；一次调用=
   * 一个批次（全有或全无由后端保证）。本方法**不**刷新树/body 读面——v2 设计
   * 读面刷新归 useSketchSystem。默认关闭由后端 flag 与 web editor gate 双层控制；
   * 不提供 drag，不写 legacy updateSketch。
   */
  applySketchEdit(request: SketchEditRequestV2): Promise<SketchEditResultV2>;
  /**
   * W-03（default-off）：v2 草图创建的传输入口。与 applyOp/applySketchEdit
   * 共用只读门/写租约/超时通道；成功后刷新树。默认关闭由 web create gate
   * （`VITE_SKETCH_V2_EDITOR=enforce` + v2 mode≠off）与后端
   * `SKETCH_V2_CREATE=off` 双层控制；调用方仅在 gate 开启时可达。
   */
  createSketchV2(request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1>;
  /**
   * D3（default-off）：v2 草图删除的传输入口。与 createSketchV2/applySketchEdit
   * 共用只读门/写租约/超时通道；一次调用 = 一个后端单事务删除（一次 undo）。
   * 成功后刷新树；失败返回 shared 稳定结果（含 referrers），不抛裸错。
   * 调用方（SketchDialog 取消 / 树删除）只在 v2 UI gate 开启时可达；后端
   * `SKETCH_V2_DELETE=off` 时原样返回 `sketch/delete-v2-disabled`，不回退 legacy。
   */
  deleteSketchV2(request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1>;
}

export function useFeatureSystem(
  connection: BriefcaseConnection | undefined,
  session: EditorSession,
  opts?: UseFeatureSystemOptions,
): UseFeatureSystem {
  // P2.4：sessionId/iModelKey/租约生命周期归 useEditorSession（共享单点）；
  // 本 hook 不再自建会话（双会话=双租约竞争）。
  const connectionKey = session.iModelKey;
  const sessionId = session.sessionId;
  const readEnabled = opts?.readEnabled ?? true;
  // B-model v1.17：活动 Part Studio id（文档路由 `?model=`）——读/写 RPC 的可选 scope。
  // 缺省（legacy 路由/A 模式）不传参数（保持旧调用 arity 与后端 legacy 服务键）。
  // P2.4 F6：scopeMode='A' 恒省略（A 文档手工 ?model= 不得进入 legacy 读/写）；
  // undefined 保持旧调用（测试/旧消费方）语义。
  const urlModelId = useWorkspaceRef()?.modelId;
  const partStudioId = opts?.scopeMode === 'A' ? undefined : urlModelId;

  const [tree, setTree] = useState<FeatureTreeEntry[]>([]);
  // ADR-FT-08 S3：旧 v1 草图文档全文档只读。初始 fail-closed；只有树读面成功且
  // 不含 legacy sketch 行时才置 false。所有写入口在 RPC/租约前检查。
  const [legacyDocumentReadOnly, setLegacyDocumentReadOnly] = useState(true);
  const legacyDocumentReadOnlyRef = useRef(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  // 租约态归共享 session（P2.4；本 hook 不再自持租约）。
  const leaseOk = session.leaseOk;
  // B6 M-A3.2a：body 读面——与树同 refresh 通道；bodiesLoadedKey 记录成功读取的
  // 连接（换连接后须重新成功一次才视为读面可用，防旧库 body 列表串场）。
  const [bodies, setBodies] = useState<BodyInfo[]>([]);
  // 有连接且读面就绪时首帧即视为「读面进行中」：零件段先骨架、不抢跑 legacy
  // 全量查询（refresh effect 落定后转 false；读面不可用才回退 legacy）。
  // P2.4：读面未就绪（B scope 解析前）不置 loading——否则骨架永挂。
  const [bodiesLoading, setBodiesLoading] = useState<boolean>(!!connectionKey && readEnabled);
  const [bodiesError, setBodiesError] = useState<string | undefined>(undefined);
  const [bodiesLoadedKey, setBodiesLoadedKey] = useState<string | undefined>(undefined);
  const bodiesLoaded = !!connectionKey && bodiesLoadedKey === connectionKey;
  // refresh 纪元序号（M5-T1 T5-①）：慢响应晚到按序号丢弃——照抄
  // useUndoRedo.ts:69,76 的 querySeqRef 模式（ref 持有，乱序响应丢弃）。
  const refreshSeqRef = useRef(0);
  const legacyDocumentWriteError = (path: string): string =>
    `web-sketch-v2/legacy-document-read-only @ ${path}`;

  const refresh = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    // P2.4 读面就绪门：B 文档 scope 解析前不得发任何读 RPC（尤其 legacy 读面）；
    // 解析完成 readEnabled 翻真 → effect 补读。F8：失能即清空读面，damaged/
    // recovery 不展示上一 scope 的树/body/错误（bodiesLoaded 也必须归零）。
    if (!readEnabled) {
      legacyDocumentReadOnlyRef.current = true;
      setLegacyDocumentReadOnly(true);
      setTree([]);
      setError(undefined);
      setLoading(false);
      setBodies([]);
      setBodiesError(undefined);
      setBodiesLoadedKey(undefined);
      setBodiesLoading(false);
      return;
    }
    if (!connectionKey) {
      legacyDocumentReadOnlyRef.current = true;
      setLegacyDocumentReadOnly(true);
      setTree([]);
      setLoading(false);
      setError(undefined);
      setBodies([]);
      setBodiesLoading(false);
      setBodiesError(undefined);
      setBodiesLoadedKey(undefined);
      return;
    }
    const client = LubanFeatureRpcInterface.getClient();
    // 省略 vs 显式 undefined：旧调用方/测试按 arity 断言——无 scope 时不得多发实参。
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    setLoading(true);
    setBodiesLoading(true);
    // 树与 body 读面并行、各自落定（bodies 失败不拖住树呈现；两路共用纪元守卫，
    // 晚到响应一律丢弃）。两路都 await，refresh 仍是「全部落定」语义（applyOp
    // 成功后的自动刷新因此不会只等树）。
    const treeCall = (async () => {
      try {
        const entries = await withOpTimeout(client.getFeatureTree(connectionKey, ...scopeArgs));
        if (seq !== refreshSeqRef.current) return; // 晚到响应按纪元丢弃（不得覆盖新树）
        const legacy = isLegacySketchDocument(entries);
        legacyDocumentReadOnlyRef.current = legacy;
        setLegacyDocumentReadOnly(legacy);
        setTree(entries);
        setError(undefined);
      } catch (err) {
        if (seq !== refreshSeqRef.current) return; // 过期请求的失败亦不得覆盖新态
        legacyDocumentReadOnlyRef.current = true;
        setLegacyDocumentReadOnly(true);
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (seq === refreshSeqRef.current) setLoading(false); // 只有最新一跳有权收 loading
      }
    })();
    const bodiesCall = (async () => {
      try {
        const next = await withOpTimeout(client.getBodies(connectionKey, ...scopeArgs));
        if (seq !== refreshSeqRef.current) return;
        setBodies(next);
        setBodiesError(undefined);
        setBodiesLoadedKey(connectionKey);
      } catch (err) {
        if (seq !== refreshSeqRef.current) return;
        // 读面失败隔离于树错误（树/对话框不受阻）；保留上一次成功值供树渲染，
        // bodiesLoaded 语义由 bodiesLoadedKey 决定（初次失败=读面不可用）。
        setBodiesError(err instanceof Error ? err.message : String(err));
      } finally {
        if (seq === refreshSeqRef.current) setBodiesLoading(false);
      }
    })();
    await Promise.all([treeCall, bodiesCall]);
  }, [connectionKey, partStudioId, readEnabled]);

  // 初始/换连接加载特征树
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // 外部 changeset / 其他编辑通道提交后刷新 + undo/redo 反转事务后刷新
  //（M5-T1 D-T9-6：反转事务不发 onCommitted——M4 终审 MS 日志实证；双订口径
  // 照官方 ModelChangeMonitor，vendored BriefcaseConnection.ts:124-128——
  // onCommitted 与 onAfterUndoRedo 并列 addListener）。
  useEffect(() => {
    if (!connection) return;
    const listener = () => {
      void refresh();
    };
    connection.txns.onCommitted.addListener(listener);
    connection.txns.onAfterUndoRedo.addListener(listener);
    return () => {
      connection.txns.onCommitted.removeListener(listener);
      connection.txns.onAfterUndoRedo.removeListener(listener);
    };
  }, [connection, refresh]);

  // 注：写租约生命周期（acquire → 10s renew → release）已上提 useEditorSession
  //（P2.4 共享会话）；本 hook 只消费 session.leaseOk / session.acquire。

  const applyOp = useCallback(async (op: FeatureOp): Promise<FeatureOpResult> => {
    if (!connectionKey) return { ok: false, error: i18next.t('partStudio.featureSystem.notConnected') };
    // 只读写门禁（B2 前端根因，hook 层防御纵深）：readonly 连接下写 op 前置
    // 拒收——不发起 acquireWriteLease（服务端租约表不校验 readonly，放行即卡
    // 35s 租约等待环）。FeatureDialog 的 canEdit 门是第一层，此门兜住绕过
    // UI 的新调用点。
    if (connection?.isReadonly) {
      return { ok: false, error: i18next.t('partStudio.featureSystem.readonlyConnection') };
    }
    if (legacyDocumentReadOnlyRef.current)
      return { ok: false, error: legacyDocumentWriteError(`op:${op.kind}`) };
    // R2-WEB-WRITE 中央写门（双保险）：off/shadow 下任何 v2 声明/params 标记在
    // RPC 之前拒收；shadow 绝不派发 v2 写。enforce 放行（后端 flag 仍须 enforce）。
    const v2WriteIssue = guardRpcV2WriteOp(op, currentRpcV2WriteMode());
    if (v2WriteIssue !== undefined)
      return { ok: false, error: formatRpcV2WriteIssue(v2WriteIssue) };
    const client = LubanFeatureRpcInterface.getClient();
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    // 租约自愈（旧源同款纪律，见文件头注）：有限重试直至陈旧租约自然过期。
    // P2.4：acquire 归共享 session（同一 sessionId + iModelKey，与注册表写方法共用）。
    const lease = await session.acquire({
      budgetMs: LEASE_OP_ACQUIRE_BUDGET_MS,
      retryMs: LEASE_OP_ACQUIRE_RETRY_MS,
    });
    if (!lease.ok) {
      return {
        ok: false,
        error: lease.holder
          ? i18next.t('partStudio.featureSystem.leaseHeldBy', { holder: lease.holder })
          : i18next.t('partStudio.featureSystem.leaseAcquireFailed'),
      };
    }
    // 超时套接（M5-T1 超时兜底）：内核悬挂 → 15s 后以 i18n 超时错误 reject，
    // 经消费方（FeatureDialog 就地 Alert）既有错误面呈现。
    const result = await withOpTimeout(client.applyFeatureOp(connectionKey, op, sessionId, ...scopeArgs));
    if (result.ok) await refresh();
    return result;
  }, [connectionKey, connection, refresh, partStudioId, session, sessionId]);

  const applyOps = useCallback(async (ops: FeatureOp[]): Promise<FeatureOpGroupResult> => {
    if (!connectionKey) return { ok: false, error: i18next.t('partStudio.featureSystem.notConnected'), results: [] };
    if (connection?.isReadonly)
      return { ok: false, error: i18next.t('partStudio.featureSystem.readonlyConnection'), results: [] };
    if (legacyDocumentReadOnlyRef.current)
      return { ok: false, error: legacyDocumentWriteError('op:group'), results: [] };
    // R2-WEB-WRITE：组提交同门（任一成员 v2 在 off/shadow 下整组拒收）。
    const mode = currentRpcV2WriteMode();
    for (const op of ops) {
      const issue = guardRpcV2WriteOp(op, mode);
      if (issue !== undefined)
        return { ok: false, error: formatRpcV2WriteIssue(issue), results: [] };
    }
    const client = LubanFeatureRpcInterface.getClient();
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const lease = await session.acquire({
      budgetMs: LEASE_OP_ACQUIRE_BUDGET_MS,
      retryMs: LEASE_OP_ACQUIRE_RETRY_MS,
    });
    if (!lease.ok) {
      return {
        ok: false,
        error: lease.holder
          ? i18next.t('partStudio.featureSystem.leaseHeldBy', { holder: lease.holder })
          : i18next.t('partStudio.featureSystem.leaseAcquireFailed'),
        results: [],
      };
    }
    const result = await withOpTimeout(client.applyFeatureOps(connectionKey, ops, sessionId, ...scopeArgs));
    if (result.ok) await refresh();
    return result;
  }, [connectionKey, connection, refresh, partStudioId, session, sessionId]);

  const previewOp = useCallback(async (op: FeatureOp): Promise<PreviewResult> => {
    if (!connectionKey)
      return { ok: false, error: i18next.t('partStudio.featureSystem.notConnected'), affected: [] };
    if (connection?.isReadonly)
      return { ok: false, error: i18next.t('partStudio.featureSystem.readonlyConnection'), affected: [] };
    if (legacyDocumentReadOnlyRef.current)
      return { ok: false, error: legacyDocumentWriteError(`op:preview:${op.kind}`), affected: [] };
    // R2-WEB-WRITE：off 下 v2 预览同样拒收（既有全禁语义）；shadow/enforce 允许
    // 影子求值（不落库/不进 OpLog）。
    const v2PreviewIssue = guardRpcV2PreviewOp(op, currentRpcV2WriteMode());
    if (v2PreviewIssue !== undefined)
      return { ok: false, error: formatRpcV2WriteIssue(v2PreviewIssue), affected: [] };
    const client = LubanFeatureRpcInterface.getClient();
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    // 预览是交互态：短预算，拿不到租约就静默不出预览（提交仍有完整 35s 自愈预算）。
    const lease = await session.acquire({ budgetMs: 2_000, retryMs: 250 });
    if (!lease.ok)
      return { ok: false, error: lease.holder ? i18next.t('partStudio.featureSystem.leaseHeldBy', { holder: lease.holder }) : '', affected: [] };
    return withOpTimeout(client.previewFeatureOp(connectionKey, op, sessionId, ...scopeArgs));
  }, [connectionKey, connection, session, sessionId, partStudioId]);

  // v1.70：重命名（特征/零件同门禁与租约通道；只改显示元数据）。
  const renameNode = useCallback(async (
    kind: 'feature' | 'body',
    id: string,
    name: string,
  ): Promise<RenameResult> => {
    if (!connectionKey)
      return { ok: false, error: i18next.t('partStudio.featureSystem.notConnected') };
    if (connection?.isReadonly)
      return { ok: false, error: i18next.t('partStudio.featureSystem.readonlyConnection') };
    if (legacyDocumentReadOnlyRef.current)
      return { ok: false, error: legacyDocumentWriteError(`op:rename:${kind}`) };
    const client = LubanFeatureRpcInterface.getClient();
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const lease = await session.acquire({
      budgetMs: LEASE_OP_ACQUIRE_BUDGET_MS,
      retryMs: LEASE_OP_ACQUIRE_RETRY_MS,
    });
    if (!lease.ok) {
      return {
        ok: false,
        error: lease.holder
          ? i18next.t('partStudio.featureSystem.leaseHeldBy', { holder: lease.holder })
          : i18next.t('partStudio.featureSystem.leaseAcquireFailed'),
      };
    }
    const result = kind === 'feature'
      ? await withOpTimeout(client.renameFeature(connectionKey, id, name, sessionId, ...scopeArgs))
      : await withOpTimeout(client.renameBody(connectionKey, id, name, sessionId, ...scopeArgs));
    if (result.ok) await refresh();
    return result;
  }, [connectionKey, connection, refresh, partStudioId, session, sessionId]);

  const renameFeature = useCallback(
    (featureId: string, name: string) => renameNode('feature', featureId, name),
    [renameNode],
  );
  const renameBody = useCallback(
    (bodyId: string, name: string) => renameNode('body', bodyId, name),
    [renameNode],
  );

  /**
   * v1.89（D-2026-12-08-06 / ADR-MAP-21 §10；default-off）：sketch v2 批次传输。
   * 与 applyOp 同一只读门/写租约/超时口径；不刷新树/body（草图设计读面刷新
   * 归 useSketchSystem）。失败以 shared `SketchEditResultV2` 稳定码返回，不抛。
   */
  const applySketchEdit = useCallback(async (
    request: SketchEditRequestV2,
  ): Promise<SketchEditResultV2> => {
    if (!connectionKey)
      return { ok: false, error: i18next.t('partStudio.featureSystem.notConnected'), code: 'sketch/not-authorized' };
    if (connection?.isReadonly)
      return { ok: false, error: i18next.t('partStudio.featureSystem.readonlyConnection'), code: 'sketch/not-authorized' };
    if (legacyDocumentReadOnlyRef.current)
      return { ok: false, error: legacyDocumentWriteError('sketch:edit'), code: 'sketch/internal' };
    const client = LubanFeatureRpcInterface.getClient();
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const lease = await session.acquire({
      budgetMs: LEASE_OP_ACQUIRE_BUDGET_MS,
      retryMs: LEASE_OP_ACQUIRE_RETRY_MS,
    });
    if (!lease.ok) {
      return {
        ok: false,
        error: lease.holder
          ? i18next.t('partStudio.featureSystem.leaseHeldBy', { holder: lease.holder })
          : i18next.t('partStudio.featureSystem.leaseAcquireFailed'),
        code: 'sketch/lease-required',
      };
    }
    try {
      return await withOpTimeout(client.applySketchEdit(connectionKey, request, sessionId, ...scopeArgs));
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        code: 'sketch/internal',
      };
    }
  }, [connectionKey, connection, partStudioId, session, sessionId]);

  /**
   * W-03（default-off）：v2 草图创建传输。与 applySketchEdit 同一只读门/写
   * 租约/超时口径；成功后刷新树（特征树行由服务端插入）。调用方（SketchDialog）
   * 只在 `VITE_SKETCH_V2_EDITOR=enforce` + v2 mode≠off 时走到这里。
   */
  const createSketchV2 = useCallback(async (
    request: CreateSketchV2RequestV1,
  ): Promise<CreateSketchV2ResultV1> => {
    if (!connectionKey)
      return { ok: false, error: i18next.t('partStudio.featureSystem.notConnected'), code: 'sketch/not-authorized' };
    if (connection?.isReadonly)
      return { ok: false, error: i18next.t('partStudio.featureSystem.readonlyConnection'), code: 'sketch/not-authorized' };
    if (legacyDocumentReadOnlyRef.current)
      return { ok: false, error: legacyDocumentWriteError('sketch:create'), code: 'sketch/internal' };
    const client = LubanFeatureRpcInterface.getClient();
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const lease = await session.acquire({
      budgetMs: LEASE_OP_ACQUIRE_BUDGET_MS,
      retryMs: LEASE_OP_ACQUIRE_RETRY_MS,
    });
    if (!lease.ok) {
      return {
        ok: false,
        error: lease.holder
          ? i18next.t('partStudio.featureSystem.leaseHeldBy', { holder: lease.holder })
          : i18next.t('partStudio.featureSystem.leaseAcquireFailed'),
        code: 'sketch/lease-required',
      };
    }
    try {
      const result = await withOpTimeout(
        client.createSketchV2(connectionKey, request, sessionId, ...scopeArgs),
      );
      if (result.ok) await refresh();
      return result;
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        code: 'sketch/internal',
      };
    }
  }, [connectionKey, connection, refresh, partStudioId, session, sessionId]);

  /**
   * D3（default-off）：v2 草图删除传输。与 createSketchV2 同一只读门/写租约/
   * 超时口径；成功后刷新树（行由服务端在同一事务删除）。失败原样返回 shared
   * 稳定结果（含 `referrers`），不抛裸错、不回退 legacy `deleteSketch`。
   */
  const deleteSketchV2 = useCallback(async (
    request: DeleteSketchV2RequestV1,
  ): Promise<DeleteSketchV2ResultV1> => {
    if (!connectionKey)
      return { ok: false, error: i18next.t('partStudio.featureSystem.notConnected'), code: 'sketch/not-authorized' };
    if (connection?.isReadonly)
      return { ok: false, error: i18next.t('partStudio.featureSystem.readonlyConnection'), code: 'sketch/not-authorized' };
    if (legacyDocumentReadOnlyRef.current)
      return { ok: false, error: legacyDocumentWriteError('sketch:delete'), code: 'sketch/internal' };
    const client = LubanFeatureRpcInterface.getClient();
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    const lease = await session.acquire({
      budgetMs: LEASE_OP_ACQUIRE_BUDGET_MS,
      retryMs: LEASE_OP_ACQUIRE_RETRY_MS,
    });
    if (!lease.ok) {
      return {
        ok: false,
        error: lease.holder
          ? i18next.t('partStudio.featureSystem.leaseHeldBy', { holder: lease.holder })
          : i18next.t('partStudio.featureSystem.leaseAcquireFailed'),
        code: 'sketch/lease-required',
      };
    }
    try {
      const result = await withOpTimeout(
        client.deleteSketchV2(connectionKey, request, sessionId, ...scopeArgs),
      );
      if (result.ok) await refresh();
      return result;
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        code: 'sketch/internal',
      };
    }
  }, [connectionKey, connection, refresh, partStudioId, session, sessionId]);

  return {
    tree,
    legacyDocumentReadOnly,
    loading,
    error,
    bodies,
    bodiesLoading,
    bodiesLoaded,
    bodiesError,
    leaseOk,
    refresh,
    applyOp,
    applyOps,
    previewOp,
    renameFeature,
    renameBody,
    applySketchEdit,
    createSketchV2,
    deleteSketchV2,
  };
}
