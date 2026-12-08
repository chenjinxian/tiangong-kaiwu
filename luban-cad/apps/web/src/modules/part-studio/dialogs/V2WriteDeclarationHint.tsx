/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R2-WEB-WRITE：v2 写载荷声明的一致提示面（9 个 FeatureOp 对话框共用）。
 *
 * - enforce：可见「paramsVersion=2 + canonical paramsDigest」声明；
 * - shadow：可见「仅校验/预览、不派发 v2 写」状态；
 * - off/legacy：不渲染（off 由既有 v2 编辑禁写提示承担，逐字不变）。
 *
 * 纯展示组件；不读 store、不发 RPC、不构造载荷。
 */

import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  formatRpcV2WriteIssue,
  isRpcV2WriteGate,
  type RpcV2CreateGate,
  type RpcV2EditGate,
} from '../internal/rpc-v2-write-gate.js';

export interface V2WriteDeclarationHintProps {
  readonly gate: RpcV2EditGate | RpcV2CreateGate;
  /** 每个对话框的稳定测试锚（`part-studio-<dialog>-v2-write-hint`）。 */
  readonly testId: string;
}

export function V2WriteDeclarationHint({
  gate,
  testId,
}: V2WriteDeclarationHintProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (!isRpcV2WriteGate(gate)) return null;
  const mode = gate.kind === 'v2-enforce' ? 'enforce' : 'shadow';
  return (
    <p
      role="note"
      className="part-studio-feature-dialog__hint"
      data-testid={testId}
      data-v2-write-mode={mode}
      data-v2-params-version={mode === 'enforce' ? '2' : undefined}
    >
      {t(mode === 'enforce' ? 'partStudio.rpcV2.writeEnforced' : 'partStudio.rpcV2.writeShadow')}
    </p>
  );
}

export interface V2CreateDeclarationHintProps {
  /** 创建门；`undefined`/legacy 时不渲染（off 行为逐字不变）。 */
  readonly gate: RpcV2CreateGate | undefined;
  /** 每个对话框的稳定测试锚（`part-studio-<dialog>-v2-create-hint`）。 */
  readonly testId: string;
}

/**
 * 创建路径的一致提示面：
 * - enforce：安全类型显示 v2 声明；不支持类型显示稳定诊断；
 * - shadow：安全类型显示「仅校验/预览、不派发」；不支持类型同稳定诊断；
 * - off/legacy：不渲染（v1 创建行为不变）。
 */
export function V2CreateDeclarationHint({
  gate,
  testId,
}: V2CreateDeclarationHintProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (gate === undefined || gate.kind === 'legacy') return null;
  if (gate.kind === 'blocked') {
    // 稳定码保持 locale-neutral；按码补一句本地化解释（无 key 时只显示码）。
    const explanation = t(`partStudio.rpcV2.issue.${gate.issue.code}`, { defaultValue: '' });
    return (
      <p
        role="alert"
        className="part-studio-feature-dialog__hint"
        data-testid={testId}
        data-v2-error={gate.issue.code}
        data-v2-error-path={gate.issue.path}
      >
        {formatRpcV2WriteIssue(gate.issue)}
        {explanation === '' ? '' : ` — ${explanation}`}
      </p>
    );
  }
  return <V2WriteDeclarationHint gate={gate} testId={testId} />;
}
