/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * settings 模块契约类型（M2 Task 7）。
 */

/** 左导航分区项 id（对齐 Onshape os-48 账户设置页 IA）。
 * 仅 profile / preferences 有真实面板，其余渲染「即将推出」占位。
 * 品牌改造（2026-12）：订阅/支付项移除（开发阶段全部功能免费）。 */
export type SettingsSectionId =
  | 'profile'
  | 'email'
  | 'preferences'
  | 'notifications'
  | 'security'
  | 'devices'
  | 'applications'
  | 'integrations'
  | 'developer'
  | 'team';

/** 左导航分区（os-48：帐户 / 团队）。 */
export interface SettingsNavSection {
  id: 'account' | 'team';
  /** i18n 键（settings.nav.sections.<id>）。 */
  labelKey: string;
  items: SettingsSectionId[];
}
