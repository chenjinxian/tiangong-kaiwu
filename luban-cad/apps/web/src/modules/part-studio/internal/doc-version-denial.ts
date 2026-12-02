/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * ADR-G2-09 §2.2/§5：DocumentVersionGate 写路径稳定拒绝码（DOC_VERSION_*）。
 *
 * 这些码是**终止性**的：文档版本在显式迁移/重开前不会自行变化，自动重试
 * （例如 push 失败后的 15s 重试）只会重复报错。消费方必须把码原样呈现给
 * 用户并停止自动重试；迁移/重开后的显式用户动作才可再次尝试。
 *
 * 当前契约五类：LEGACY_WRITE_BLOCKED / MISSING / UNSUPPORTED / INVALID /
 * MISMATCH。未来新增的 DOC_VERSION_* 码同样按终止处理（前缀分类）。
 */

const DOC_VERSION_CODE_PATTERN = /\bDOC_VERSION_[A-Z0-9_]+\b/;

/**
 * 从 push/RPC 错误中提取稳定码。后端经错误消息透传稳定码；未识别的
 * `DOC_VERSION_*`（未来新增）也返回原码——调用方一律按终止处理。
 */
export function findDocVersionDenialCode(error: unknown): string | undefined {
  const message = error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : String(error);
  return DOC_VERSION_CODE_PATTERN.exec(message)?.[0];
}
