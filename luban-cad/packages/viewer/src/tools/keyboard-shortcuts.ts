/**
 * Copyright (c) LubanCAD. All rights reserved. Licensed under the MIT License.
 *
 * registerDefaultShortcuts 子集移植（M4 Task 3；源旧应用 src/core/
 * shortcuts/KeyboardManager.ts）——brief 钉死：仅 Undo/Redo/Delete/Escape 相关键
 * 位，全表（Ctrl+A 选择/视图单键 f r p z w/s）移植延后。
 *
 * 与旧实现的差异（诚实登记，勿静默）：
 *  - 键位→toolId 直连：旧表 Undo/Redo 绑 'LubanCad.Undo'/'LubanCad.Redo'，旧应用
 *    从未注册这两个 toolId（死绑定，tools.run 返回 false）——此处绑 vendored
 *    editor-frontend 内置 UndoTool/RedoTool 的真实 toolId 'Undo'/'Redo'
 *    （ensureEditTools 已注册；M4-T4 顶栏撤销/重做走同一标准通道）；
 *  - Delete：旧应用的 useEditorKeyboard（已于 2026-12-12 删除；非
 *    KeyboardManager）处理，回调式 deleteSelected()——此处绑注册在册的标准
 *    DeleteElementsTool（选择集语义同源，不引第二套删除 API）；
 *  - 派发接线：旧 KeyboardManager 需 app 侧键盘 hook 调
 *    handleKeyDown(e)——现由本模块自挂 window 监听（幂等；本模块独占
 *    Undo/Redo/Delete/Escape，Ctrl+S 当前未绑定）；INPUT/TEXTAREA/contentEditable 焦点守卫（旧 Delete
 *    守卫同口径，扩至全键位）；
 *  - Escape 分支不拦断传播（review-8 I-1 收口）：监听在 window 捕获段，Escape
 *    曾以 preventDefault+stopPropagation 派发——事件在抵达 target/冒泡段之前
 *    被杀，右键菜单 Escape 收合与 iTwinUI Dialog Escape 关闭全灭（真实浏览器
 *    探针实证）；现原样放行，工具取消与浮层 dismissal 两层语义共存（详见
 *    Escape 分支内注）。
 */

import { IModelApp } from '@itwin/core-frontend';

/** 可编辑标签守卫集：焦点落在这些标签/contentEditable 内不派发工具键。 */
const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

let installed = false;

/**
 * App-owned guard for the global Delete shortcut (default inactive).
 *
 * The v2 sketch edit surface owns Delete/Backspace while it is active (its
 * overlay selects/deletes canonical sketch entities and must be able to refuse
 * with zero write). The standard DeleteElementsTool must NOT start in parallel:
 * its tool-change effect clears the store-only sketch selection and it can
 * target iModel elements while a sketch is being edited. The app sets this
 * guard (see PartStudioCanvas); the viewer shortcut skips the standard Delete
 * dispatch while the guard returns true and leaves the event untouched so the
 * sketch overlay's own capture listener runs. `undefined` keeps the historical
 * behavior byte-identical.
 */
let deleteShortcutGuard: ((event: KeyboardEvent) => boolean) | undefined;

/**
 * ADR-FT-08 S3：全局写门。app 在旧 v1 文档（或只读连接）下设置该守卫，
 * viewer 的 Ctrl+Z/Ctrl+Y/Delete 快捷键不得启动 Undo/Redo/DeleteElements。
 * `undefined` 保持历史行为逐字不变。
 */
let editorWriteGuard: (() => boolean) | undefined;

/** Install/clear the app-owned global write guard (idempotent). */
export function setEditorWriteGuard(guard: (() => boolean) | undefined): void {
  editorWriteGuard = guard;
}

/** Install/clear the app-owned Delete shortcut guard (idempotent). */
export function setDeleteShortcutGuard(
  guard: ((event: KeyboardEvent) => boolean) | undefined,
): void {
  deleteShortcutGuard = guard;
}

/** 键位是否命中输入焦点（守卫：编辑框内击键不触发工具；旧 app 键盘 hook
 * 以 document.activeElement 判定，事件目标优先——合成派发 target 缺元素时回退）。 */
function isEditableTarget(e: KeyboardEvent): boolean {
  const target = (e.target instanceof Element ? e.target : document.activeElement) as HTMLElement | null;
  if (!target) return false;
  const tag = target.tagName;
  return EDITABLE_TAGS.has(tag) || target.isContentEditable === true;
}

/** 键位派发（window keydown；导出仅供测试/未来 app 侧复用）。 */
export function handleEditorKeyDown(e: KeyboardEvent): void {
  if (!installed || isEditableTarget(e)) return;

  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();

  if (ctrl && key === 'z' && !e.shiftKey) {
    e.preventDefault();
    e.stopPropagation();
    if (editorWriteGuard?.() === true) return;
    void IModelApp.tools.run('Undo');
    return;
  }
  if (ctrl && ((key === 'z' && e.shiftKey) || key === 'y')) {
    e.preventDefault();
    e.stopPropagation();
    if (editorWriteGuard?.() === true) return;
    void IModelApp.tools.run('Redo');
    return;
  }
  if (!ctrl && !e.altKey && key === 'delete') {
    // App-owned Delete (e.g. an active v2 sketch edit overlay): do not start
    // the standard element tool and do not consume the event; the app's own
    // capture handler decides skip/refuse/delete with zero write semantics.
    if (deleteShortcutGuard?.(e) === true)
      return;
    e.preventDefault();
    e.stopPropagation();
    if (editorWriteGuard?.() === true) return;
    void IModelApp.tools.run('DeleteElements');
    return;
  }
  if (!ctrl && !e.altKey && key === 'escape') {
    // review-8 I-1 收口：本监听挂 window 捕获段，此前的 preventDefault +
    // stopPropagation 会把事件在抵达 target/冒泡段之前杀死——右键菜单的
    // Escape 收合、iTwinUI Dialog 的 Escape 关闭（React 根容器委托的
    // onKeyDown）全部失灵（评审真实浏览器探针实证）。现事件原样放行：浮层
    // dismissal 与工具取消两层语义共存（浮层先行收合，startDefaultTool 照常
    // 发生）。preventDefault 一并去掉：本分支语义由显式 startDefaultTool 承
    // 载，无需抑制任何浏览器默认行为，而下游存在按 defaultPrevented 短路的
    // 处理器（iTwinUI DropdownMenu 的 mergeEventHandlers 链），留置会无差别
    // 抑制它们。其余键位（Ctrl+Z/Ctrl+Y/Delete）保持拦断不变——无下游
    // dismissal 语义，单次派发即消费。
    void IModelApp.toolAdmin?.startDefaultTool();
  }
}

/**
 * 安装默认快捷键子集（幂等；ensureEditTools 尾部调用）。
 * 卸载走 unregisterDefaultShortcuts（测试/页签卸载场景）。
 */
export function registerDefaultShortcuts(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('keydown', handleEditorKeyDown, true);
}

/** 卸载键位派发（幂等）。 */
export function unregisterDefaultShortcuts(): void {
  if (!installed || typeof window === 'undefined') return;
  installed = false;
  window.removeEventListener('keydown', handleEditorKeyDown, true);
}

/** 安装态查询（已安装则勿二次绑定 Undo/Redo 键）。 */
export function isDefaultShortcutsInstalled(): boolean {
  return installed;
}
