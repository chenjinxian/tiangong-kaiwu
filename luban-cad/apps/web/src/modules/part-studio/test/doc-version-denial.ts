/**
 * S6 DOC_VERSION_* 写拒绝码（后端稳定契约；公开依据 ADR-G2-09 §2.2/§5）。
 *
 * 前端测试只钉**契约面**：稳定码必须到达用户可见面（Alert/notification/
 * 对话框错误区），且拒绝不得改变本地特征树/params/选择/乐观状态，不得自动
 * 重试。这里不复制后端实现或私有证据，只列跨仓消费的稳定码常量。
 */

/** 写路径五类稳定拒绝码（legacy 写封锁 / 缺失 / 未知更高 / 非法 / 请求不一致）。 */
export const DOC_VERSION_WRITE_DENIAL_CODES = [
  'DOC_VERSION_LEGACY_WRITE_BLOCKED',
  'DOC_VERSION_MISSING',
  'DOC_VERSION_UNSUPPORTED',
  'DOC_VERSION_INVALID',
  'DOC_VERSION_MISMATCH',
] as const;

export type DocVersionWriteDenialCode = (typeof DOC_VERSION_WRITE_DENIAL_CODES)[number];

/** 构造测试用拒绝消息：稳定码必须原样出现在消息里（与 RPC 错误面同形）。 */
export function docVersionDenialMessage(code: DocVersionWriteDenialCode): string {
  return `document version gate denied write: ${code}`;
}
