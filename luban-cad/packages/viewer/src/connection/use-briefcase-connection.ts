/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * useBriefcaseConnection（M4 Task 1）：可写编辑连接 hook——语义逐行移植自
 * 旧应用查看器包的 `useBriefcaseConnection.ts`（2026-10-22；旧包已删除）：
 * - 打开流：`lubanIpc.downloadBriefcase(iTwinId, iModelId, readonly)`（后端定位/下载
 *   .bim）→ `BriefcaseConnection.openFile({ fileName, readonly, key: fileName })`
 *   （key=fileName 供后端 findByFilename 兼容；openFile 自身触发 openBriefcase IPC）；
 * - options=null 短路：零 IPC，并关既有连接（权限未载前防竞态的调用姿态与旧应用一致）；
 * - 关闭纪律：isClosing 重入保护（连卸两次只关一次，重入方 50ms 轮询等首次关完）；
 *   卸载 cleanup + beforeunload 同步置空引用后 fire-and-forget close（防「key in use」）；
 * - 出口代理 saveChanges/pushChanges/pullChanges（connection 未就绪时 no-op 不抛）。
 * 前置：LocalhostIpcApp 已 startup（host/web-initializer 的 acquireViewer 负责）。
 *
 * G-H3（Named Version 会话内只读打开）：新增内部 option `versionTarget`——
 * 存在时改走 shared 1.1.0 的 `downloadVersionBriefcase`（不占用 briefcase 写位、
 * 不触碰 head），强制 `readonly: true` 打开，并以 `version` 暴露不可变版本身份。
 * 缺省（versionTarget 缺省）仍走 latest-head `downloadBriefcase` 原路径，行为不变。
 * 目标内容参与重开判定（JSON 键），版本→head/版本→版本切换会重建连接；`retry`
 * 只重跑打开流（409 CheckpointNotReady 的可重试入口），绝不回退 head。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BriefcaseConnection, IpcApp } from '@itwin/core-frontend';
import { IpcSession, RpcManager } from '@itwin/core-common';
import {
  lubanIpcChannel,
  type LubanIpcInterface,
  type VersionOpenResult,
  type VersionOpenTarget,
} from '@luban-cad/shared';

export interface UseBriefcaseConnectionOptions {
  iTwinId: string;
  iModelId: string;
  /** 只读打开（不占 briefcase 写位） */
  readonly?: boolean;
  /**
   * 只读命名版本目标（G-H3）：存在时走 `downloadVersionBriefcase` 并强制只读；
   * 缺省=latest-head 原路径。对象内容以 JSON 键参与重开判定（同内容不重建）。
   */
  versionTarget?: VersionOpenTarget;
}

/** IPC 存活探针上限：后端重启后旧 WebSocket 已死但 IpcApp.isValid 仍为真。 */
const IPC_LIVENESS_TIMEOUT_MS = 8_000;

/**
 * `/ipc` WebSocket 存活探针。
 *
 * 页面级 host 复用同一条 WebSocket（display-test-app 口径）；后端 MS 重启后
 * `IpcApp.isValid`/`IpcSession.active` 依旧为真，`downloadBriefcase` 会向已死
 * socket 发请求并**永久悬挂**（2026-11-10 真栈复现：页面停在“正在打开文档…”）.
 * 用轻量、与 iModel 无关的官方 IPC `queryConcurrency` 探活：存活则立即返回；
 * 8s 无响应则按连接已断开报错，让错误面出现“刷新页面”恢复入口。
 */
async function assertIpcAlive(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      IpcApp.appFunctionIpc.queryConcurrency('io'),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(
            '建模服务连接已断开（/ipc WebSocket 无响应，后端可能已重启）。请刷新页面重新连接。',
          )),
          IPC_LIVENESS_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** IPC 拒绝会跨传输丢失 Error 类型/prototype——此型只用于在包装后的 Error 上
 * 保留 `code`/`statusCode`（web 侧 409 CheckpointNotReady 可重试判定消费）。 */
type ErrorWithMetadata = Error & { code?: unknown; statusCode?: unknown };

function toConnectionError(err: unknown): Error {
  const record = typeof err === 'object' && err !== null
    ? err as Record<string, unknown>
    : undefined;
  const message = err instanceof Error
    ? err.message
    : (record && typeof record.message === 'string' ? record.message : String(err));
  const error: ErrorWithMetadata = err instanceof Error ? err : new Error(message);
  if (record) {
    if (record.code !== undefined && error.code === undefined) {
      Object.defineProperty(error, 'code', { value: record.code, enumerable: true, configurable: true });
    }
    if (record.statusCode !== undefined && error.statusCode === undefined) {
      Object.defineProperty(error, 'statusCode', {
        value: record.statusCode,
        enumerable: true,
        configurable: true,
      });
    }
  }
  return error;
}

export interface UseBriefcaseConnectionResult {
  /** 已打开的可写连接；未就绪为 null */
  connection: BriefcaseConnection | null;
  isLoading: boolean;
  error: Error | null;
  /** 版本目标打开成功后的不可变版本身份（G-H3）；latest-head 路径恒 null。 */
  version: VersionOpenResult | null;
  /** 重试打开流（同 iTwin/iModel/target；409 CheckpointNotReady 的可重试入口）。 */
  retry: () => void;
  /** 本地保存未提交变更；connection 未就绪时 no-op */
  saveChanges: (description?: string) => Promise<void>;
  /** 推送本地 changeset 到 iModelHub（需要时先 pull） */
  pushChanges: (description: string) => Promise<void>;
  /** 从 iModelHub 拉取最新 changeset */
  pullChanges: () => Promise<void>;
}

export function useBriefcaseConnection(
  options: UseBriefcaseConnectionOptions | null
): UseBriefcaseConnectionResult {
  const [connection, setConnection] = useState<BriefcaseConnection | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  // G-H3：版本目标成功打开后的不可变身份；latest-head/关闭/重开时清空。
  const [version, setVersion] = useState<VersionOpenResult | null>(null);
  // 重试只递增此 token（同 options/target 重跑 effect）；不改目标、不回退 head。
  const [retryToken, setRetryToken] = useState(0);

  // 清理用的连接引用与关团重入哨兵（ref 持有，避开 effect 依赖）
  const connectionRef = useRef<BriefcaseConnection | null>(null);
  const isClosingRef = useRef(false);

  // 提到外层作用域，effect 依赖数组才能引用
  const iTwinId = options?.iTwinId;
  const iModelId = options?.iModelId;
  const readonly = options?.readonly;
  const versionTarget = options?.versionTarget;
  // 对象内容键（缺省 null）：同内容目标不重建连接；切换 target 才重开。
  const versionKey = versionTarget ? JSON.stringify(versionTarget) : null;

  // 清理：同步置关团哨兵防重入，再异步关连接
  const cleanup = useCallback(async (): Promise<void> => {
    if (isClosingRef.current) {
      // 已在关闭中，等它完成
      while (isClosingRef.current) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      return;
    }

    const conn = connectionRef.current;
    // 版本身份与连接同生命周期：无连接（含下载中切换）也必须清空。
    setVersion(null);
    if (!conn) return;

    isClosingRef.current = true;
    connectionRef.current = null;
    setConnection(null);

    try {
      await conn.close();
      // eslint-disable-next-line no-console
      console.log('[useBriefcaseConnection] Connection closed successfully');
    } catch (err) {
      // 关闭失败忽略（文件可能已关）
      // eslint-disable-next-line no-console
      console.warn('[useBriefcaseConnection] Error closing connection:', err);
    } finally {
      isClosingRef.current = false;
    }
  }, []);

  useEffect(() => {
    // options 为 null（禁用）时关既有连接并短路——不做任何 IPC
    if (!iTwinId || !iModelId) {
      void cleanup();
      setIsLoading(false);
      setError(null);
      setVersion(null);
      return;
    }

    let cancelled = false;

    const open = async (): Promise<void> => {
      // 等既有清理完成再开
      if (isClosingRef.current) {
        while (isClosingRef.current) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
      }

      // IpcApp 就绪门（2026-10-26 生产 bundle 实证竞态）：头注「前置：已 startup」
      // 此前只靠 useViewport 挂载效应序 + 权限查询耗时「偶然」成立——dev :5300
      // 一直绿，生产 bundle（:5301）权限解析快于 WS 握手时 downloadBriefcase 先于
      // IpcApp._ipc 就位，makeIpcProxy 代理首调即抛 "Expected value to be defined"
      // 且 error 终态不可自愈。显式轮询 isValid（60s 封顶：冷会话含 WS+原生库
      // 装载，比 30s 稳；acquireViewer 由 useViewport 并行推进，此处只等不启）。
      // P2.8 reload 实证：`IpcApp.isValid` 在 LocalhostIpcApp.startup 首句即真，
      // 但 `IpcSession.start` 要等 `IpcApp.startup` 完成才把 RPC 拦截到 IPC——
      // 两者之间打开连接会让 useEditorSession/usePartStudios 的 getClient 仍绑定
      // BentleyCloud HTTP（reload 实测 acquireWriteLease/listPartStudios/queryRows
      // POST /LubanCAD/... → SPA origin 404；空列表进而自动建第二个默认 Part Studio）。
      // 等两者都就绪再下载/开连接，所有后续 RPC 恒走 IPC。
      for (let i = 0; i < 600 && !(IpcApp.isValid && IpcSession.active); i++) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (!IpcApp.isValid || !IpcSession.active) {
        setError(new Error('LocalhostIpcApp/IpcSession startup 未就绪（60s）——检查 /ipc WebSocket 连通'));
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);
      setVersion(null);

      try {
        // 存活探针（2026-11-10）：isValid/IpcSession.active 不能证明 socket
        // 仍活着——后端重启后二者残留为真，downloadBriefcase 会永久悬挂。
        await assertIpcAlive();
        if (cancelled) return;

        // Step 1：后端定位（或下载）briefcase。版本目标（G-H3）走只读版本
        // 通道——绝不取写位/绝不动 head；latest-head 原路径逐字节不变。
        const lubanIpc = IpcApp.makeIpcProxy<LubanIpcInterface>(lubanIpcChannel);
        let fileName: string;
        // 版本身份只在 openFile 成功后才对外发布（见 Step 2 之后）——下载成功
        // 但打开失败/取消时不得暴露「有版本、无连接」的伪就绪态。
        let resolvedVersion: VersionOpenResult | null = null;
        if (versionTarget) {
          const versionResult = await lubanIpc.downloadVersionBriefcase({
            iTwinId,
            iModelId,
            target: versionTarget,
          });
          if (cancelled) return;
          // fail-closed：shared 1.1.0 契约恒为未分配保留位（0）且只读；任何偏差
          // 都不得以写连接打开（宁可报错，不把版本误开成可写 head）。
          if (versionResult.readonly !== true || versionResult.briefcaseId !== 0) {
            throw new Error(
              `版本打开返回非只读 briefcase（readonly=${String(versionResult.readonly)}, `
              + `briefcaseId=${String(versionResult.briefcaseId)}），已拒绝打开`,
            );
          }
          resolvedVersion = versionResult;
          fileName = versionResult.fileName;
        } else {
          const result = await lubanIpc.downloadBriefcase(iTwinId, iModelId, readonly);
          if (cancelled) return;
          fileName = result.fileName;
        }

        // Step 2：开连接（内部自动触发 openBriefcase IPC）；
        // key 用 fileName，供后端按文件名查找。版本目标强制只读。
        const conn = await BriefcaseConnection.openFile({
          fileName,
          readonly: versionTarget ? true : (readonly ?? false),
          key: fileName,
        });

        if (cancelled) {
          void conn.close();
          return;
        }

        // P2.8 reload 修复：为字符串键 RPC（注册表 listPartStudios 等）设置 RPC
        // 路由 fallback token。BriefcaseConnection.openFile 的 IPC 路径不像
        // CheckpointConnection 那样调用 RpcManager.setIModel；若注册表 RPC 在首个
        // fallback token 出现前发出，BentleyCloudRpcProtocol.supplyPathForOperation
        // 会抛 "Invalid iModelToken for RPC operation request"（reload 时序彩票）。
        // 必须在把 connection 暴露给 React 之前同步设置。
        RpcManager.setIModel(conn);

        connectionRef.current = conn;
        setConnection(conn);
        // 连接就位后才发布版本身份（openFile 失败/取消 → version 恒 null）。
        if (resolvedVersion) setVersion(resolvedVersion);
        // eslint-disable-next-line no-console
        console.log('[useBriefcaseConnection] Connection opened:', fileName);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('[useBriefcaseConnection] Failed to open connection:', err);
        if (!cancelled) {
          // 保留 code/statusCode（IPC 普通对象拒绝）——409 CheckpointNotReady
          // 的可重试判定在 web 侧消费，不在此处吞成裸 message。
          setVersion(null);
          setError(toConnectionError(err));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void open();

    return () => {
      cancelled = true;
      void cleanup();
    };
    // readonly 是首开定读写语义（刻意不入依赖，权限/模式漂移不得重开）；
    // versionKey 只随 target 内容变化——同内容对象不重建，切换版本/回 head 才重开。
    // retryToken 仅由 retry() 推进（同目标重试，409 可重试入口）。
  }, [iTwinId, iModelId, versionKey, retryToken, cleanup]);

  // 页面卸载：同步置空引用 + fire-and-forget close（beforeunload 里无法 await），
  // 防「key in use」——与旧应用同款处理
  useEffect(() => {
    const handleBeforeUnload = (): void => {
      const conn = connectionRef.current;
      if (conn) {
        connectionRef.current = null;
        void conn.close().catch(() => undefined);
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  const saveChanges = useCallback(async (description?: string): Promise<void> => {
    if (connectionRef.current) {
      // 上游 5.9 对 saveChanges 标记 deprecated（指向 EditCommand 方法）；本仓编辑管道
      // 硬约束事务仍走 BriefcaseTxns/saveChanges（luban-cad/CLAUDE.md 铁律 1），保持移植语义。
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      await connectionRef.current.saveChanges(description);
    }
  }, []);

  const pushChanges = useCallback(async (description: string): Promise<void> => {
    if (connectionRef.current) {
      await connectionRef.current.pushChanges(description);
    }
  }, []);

  const pullChanges = useCallback(async (): Promise<void> => {
    if (connectionRef.current) {
      await connectionRef.current.pullChanges();
    }
  }, []);

  // 重试打开流（同 iTwin/iModel/target/readonly 首开语义）：只推进 token；
  // effect cleanup 会先关旧连接（失败态通常无连接），绝不回退 latest head。
  const retry = useCallback((): void => {
    setRetryToken((token) => token + 1);
  }, []);

  return { connection, isLoading, error, version, retry, saveChanges, pushChanges, pullChanges };
}
