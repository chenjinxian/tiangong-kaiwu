# 玄镜CAD brand assets

Original mark for **玄镜CAD (Xuanjing CAD)**, owned by **云基智慧工程股份有限公司**.

The composition (tile, mirror ring, rim glint, palette) is original artwork created for this
product. No third-party logos, trademarks, or downloaded assets are copied or used. The 玄
glyph was set in Microsoft YaHei UI (an available Windows CJK face) and converted to cubic
outline paths, so the SVGs are self-contained: no font file is included or needed at runtime.

## Palette

| Token | Hex | Use |
|---|---|---|
| Ink Navy | `#0B1E33` | Tile and opaque backgrounds |
| Jade Mirror | `#4FD1C5` | Mirror ring |
| Ice Glyph | `#E9F8F6` | 玄 glyph |
| Mint Glint | `#B8F5EC` | Upper-left rim glint (90% opacity) |

## Geometry intent

- 64 x 64 viewBox. Ink-navy rounded tile (corner radius 14); the mirror ring is held at roughly
  20% padding from every tile edge.
- Jade ring = dark mirror / lens. The mint arc on the upper-left rim reads as reflected light.
- The outlined 玄 is optically centred inside the ring and fitted to a 14-unit maximum radius,
  leaving even breathing room inside the mirror.
- Ring and glyph strokes are deliberately bold (ring 3.2 units in the 64 viewBox) and use round
  caps/joins so the silhouette survives 16-24 px.
- `favicon.svg` removes the glint, thickens the ring to 3.9 units, and adds a 0.9-unit stroke to
  the glyph outline for small-size punch.

## Files

| File | Size | Notes |
|---|---|---|
| `xuanjing-mark.svg` | 64 x 64 viewBox | Master mark; transparent outside the rounded tile |
| `favicon.svg` | 64 x 64 viewBox | Simplified heavyweight favicon variant |
| `icon-192.png` | 192 x 192 | Rounded tile, transparent corners |
| `icon-512.png` | 512 x 512 | Rounded tile, transparent corners |
| `apple-touch-icon.png` | 180 x 180 | Opaque full-bleed navy, content inside safe padding |
| `maskable-512.png` | 512 x 512 | Opaque full-bleed navy; ring content ~20% from every edge |

## Generation

The SVGs carry the final vector geometry (no text elements, no external references, no embedded
raster). PNGs are rendered at native resolution from the same coordinates with Windows .NET
`System.Drawing` (GDI+) using anti-aliasing, round caps and round joins. No network downloads
are involved in producing the final assets.

The glyph outline is derived from Microsoft YaHei UI and is used as letterform artwork for the
product name; the design and all surrounding elements are original to this project.
