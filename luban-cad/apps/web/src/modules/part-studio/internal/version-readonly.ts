/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * version-readonly（G-H3；AIRR-2026-11-30-VERSION-READONLY-UI）：Named Version
 * 会话内只读打开的**纯语义层**（无 React/无 RPC/无 UI）——
 * - `VersionReadonlyRequest`：会话内选中的命名版本（id+name）；无版本 URL/route。
 * - `versionTargetFor`：请求 → shared 1.1.0 `VersionOpenTarget`（viewer 内部
 *   option 消费；不改 shared 契约）。
 * - `isCheckpointNotReadyError` / `toVersionReadonlyError`：409
 *   `CheckpointNotReady` 的可重试判定。后端契约带稳定 `code`/`statusCode`；
 *   IPC 若只保留 message，则回退 message 的 checkpoint 语义，避免把普通打开
 *   失败误报成可重试。
 * - 语义边界（禁止误报）：版本只读是**主动选择**的版本视图，既不是权限只读、
 *   也不是 A 旧文档只读、更不是连接相位漂移（首开只读）；页面据此显示版本
 *   横幅并抑制「刷新以可写重开」的 readonlyBlocked 提示。
 */

import type { VersionOpenResult, VersionOpenTarget } from '@luban-cad/shared';

/** 会话内选中的命名版本（无持久 URL；仅页面 state）。 */
export interface VersionReadonlyRequest {
  namedVersionId: string;
  /** 行内显示名（点击时的 NV 名称；结果契约不含名称）。 */
  name: string;
}

/** 版本打开失败态（message 原文 + 409 可重试语义）。 */
export interface VersionReadonlyErrorState {
  message: string;
  /** 仅 409 CheckpointNotReady 为 true——其余（404/未支持/契约违例）fail-closed。 */
  retryable: boolean;
}

/** 版本只读视图（Session/Dock/Tabs 呈现面；error 优先于 resolved）。 */
export interface VersionReadonlyView {
  request: VersionReadonlyRequest;
  /** downloadVersionBriefcase 解析出的不可变身份；打开中/失败时为 null。 */
  resolved: VersionOpenResult | null;
  isLoading: boolean;
  error: VersionReadonlyErrorState | null;
}

/** 请求 → IPC 目标（缺省 undefined = latest-head 原路径）。 */
export function versionTargetFor(
  request: VersionReadonlyRequest | null | undefined,
): VersionOpenTarget | undefined {
  return request ? { namedVersionId: request.namedVersionId } : undefined;
}

function errorRecord(error: unknown): Record<string, unknown> | undefined {
  return typeof error === 'object' && error !== null
    ? error as Record<string, unknown>
    : undefined;
}

/**
 * 409 `CheckpointNotReady` 判定：`code === 'CheckpointNotReady'` 或
 * `statusCode === 409`（版本打开端点的 409 语义唯一定义为 checkpoint 未就绪），
 * 或 IPC 丢失元数据后 message 仍含 `CheckpointNotReady` 令牌。
 */
export function isCheckpointNotReadyError(error: unknown): boolean {
  const record = errorRecord(error);
  if (!record) {
    return typeof error === 'string' && /\bCheckpointNotReady\b/.test(error);
  }
  if (record.code === 'CheckpointNotReady' || record.statusCode === 409) return true;
  const message = typeof record.message === 'string' ? record.message : '';
  return /\bCheckpointNotReady\b/.test(message);
}

/** 错误原文（Error / IPC 普通对象 message / 其它字符串化；不裁剪诊断线索）。 */
export function versionErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  const record = errorRecord(error);
  if (record && typeof record.message === 'string' && record.message) return record.message;
  return String(error);
}

export function toVersionReadonlyError(error: unknown): VersionReadonlyErrorState {
  return {
    message: versionErrorMessage(error),
    retryable: isCheckpointNotReadyError(error),
  };
}
