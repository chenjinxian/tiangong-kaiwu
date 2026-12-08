/**
 * 2026-11-27 B3 存储加固：Vite dev 的 `/azurite` 代理只放行 tile 读取。
 *
 * 浏览器契约只包含 tile cache 路径
 * `/azurite/<account>/<container>/tiles/...`。baseline blob、容器/虚拟目录
 * 列举与 SAS 探测不属于前端；与部署 nginx 的 dev/default 模板一致，它们在
 * dev 也返回本地 404（不代理到 Azurite）。
 *
 * 保留查询串剥离：SAS 位于 `?` 之后，匹配只看路径本身。
 *
 * 路径段拒绝：`.`/`..`、编码点/斜杠/反斜杠（`%2e`/`%2f`/`%5c`）、字面反斜杠
 * 和连续斜杠。它们可能在代理/上游被规范化成非 tile 路径，不能交给 Azurite
 * 做二次解释。
 */
const AZURITE_TILE_PATH = /^\/azurite\/[^/]+\/[^/]+\/tiles\//;
const FORBIDDEN_PATH = /(?:^|\/)\.{1,2}(?:\/|$)|%2e|%2f|%5c|\\|\/{2,}/i;

export function isDevAzuriteTilePath(url: string | undefined): boolean {
  if (!url) return false;
  const pathname = url.split('?')[0];
  if (pathname === undefined || FORBIDDEN_PATH.test(pathname)) return false;
  return AZURITE_TILE_PATH.test(pathname);
}
