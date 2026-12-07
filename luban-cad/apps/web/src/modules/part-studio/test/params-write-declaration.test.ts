/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R1-FIX（review2）：FeatureOp 写者 params 代际声明契约——
 * `paramsDigest` 仅随显式 `paramsVersion:2` 透传；v1/legacy（含 undefined
 * version）不得携带 digest（shared `readRawParamsDeclaration` 会拒收）。
 * 四个对话框（Feature/Shell/MoveFace/Draft）与本轮新增的 Hole/CPlane 共用
 * 同一 helper，避免再次出现倒置条件。
 */
import { describe, expect, it } from 'vitest';
import { featureOpParamsDeclaration } from '../internal/params-write-declaration.js';

const DIGEST = `sha256:${'a'.repeat(64)}`;

describe('featureOpParamsDeclaration', () => {
  it('paramsVersion=2 + digest → 两者都透传（v2 声明必须携带 canonical digest）', () => {
    expect(featureOpParamsDeclaration(2, DIGEST)).toEqual({
      paramsVersion: 2,
      paramsDigest: DIGEST,
    });
  });

  it('paramsVersion=2 无 digest → 只透传版本（digest 缺省由后端计算）', () => {
    expect(featureOpParamsDeclaration(2, undefined)).toEqual({ paramsVersion: 2 });
  });

  it('paramsVersion=1 + digest → 不携带 digest（legacy 声明不得升 v2）', () => {
    expect(featureOpParamsDeclaration(1, DIGEST)).toEqual({ paramsVersion: 1 });
  });

  it('无 paramsVersion + digest → 不携带任何声明（digest 无 version 非法）', () => {
    expect(featureOpParamsDeclaration(undefined, DIGEST)).toEqual({});
  });

  it('旧载荷（都缺省）→ 空声明（payload 逐字兼容）', () => {
    expect(featureOpParamsDeclaration(undefined, undefined)).toEqual({});
  });
});
