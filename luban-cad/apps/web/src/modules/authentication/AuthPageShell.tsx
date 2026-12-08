import React from 'react';
import { BrandCopyright } from '@common/components/BrandCopyright.js';
import './AuthPageShell.css';

export interface AuthPageShellProps {
  /** 右侧视觉槽（Onshape 采集的 hero 位） */
  hero: React.ReactNode;
  children: React.ReactNode;
}

export function AuthPageShell({ hero, children }: AuthPageShellProps): React.JSX.Element {
  return (
    <div className="auth-shell">
      <div className="auth-shell__form">
        <div className="auth-shell__content">
          {children}
          {/* 品牌改造：登录/注册/找回/确认共用公司版权行。 */}
          <div className="auth-shell__copyright">
            <BrandCopyright logoTheme="light" />
          </div>
        </div>
      </div>
      <div className="auth-shell__hero" data-testid="auth-hero">{hero}</div>
    </div>
  );
}
