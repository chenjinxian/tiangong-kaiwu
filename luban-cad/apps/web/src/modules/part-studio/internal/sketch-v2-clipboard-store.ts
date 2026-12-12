/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer E（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.5/§10）：
 * **v2 原生剪贴板会话存储**——纯内存状态，不持久化、不跨 reload、不写
 * localStorage/sessionStorage，也不触碰 v1 `sketch-clipboard.ts` 的模块态。
 *
 * 边界：
 * - 只保存 `createSketchV2ClipboardSnapshot` 产出的纯数据快照；不做设计读、
 *   不发 RPC、不触发写/undo。
 * - 与 legacy 剪贴板是两个独立的模块级状态（不同对象/键）；本模块不导入
 *   legacy 剪贴板，legacy 清空/覆盖不会影响 v2 会话剪贴板。
 */

import type { SketchV2ClipboardSnapshot } from './sketch-v2-clipboard-plan.js';

/**
 * 单一 v2 会话剪贴板状态。`set` 只接受已构造的快照；`get` 返回原对象引用
 * （快照类型只读，调用方不得就地修改）。
 */
export class SketchV2ClipboardStore {
  private snapshot: SketchV2ClipboardSnapshot | undefined;

  public has(): boolean {
    return this.snapshot !== undefined;
  }

  public get(): SketchV2ClipboardSnapshot | undefined {
    return this.snapshot;
  }

  public set(snapshot: SketchV2ClipboardSnapshot): void {
    this.snapshot = snapshot;
  }

  public clear(): void {
    this.snapshot = undefined;
  }
}

/** 页面会话内的默认 v2 剪贴板（非持久；刷新/卸载即丢弃）。 */
export const sketchV2ClipboardSession = new SketchV2ClipboardStore();
