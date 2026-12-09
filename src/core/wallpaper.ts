/** 背景图定位时的基准缩放；100% 时正好 cover，不额外裁切。 */
export const WALLPAPER_PAN_ZOOM = 1

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 50))
}

/**
 * 把 0–100 的焦点位置换算成 CSS translate 百分比。
 * 缩放越大，可移动的余量越大；拖拽范围会随背景缩放一起扩展。
 */
export function wallpaperPan(
  x: number,
  y: number,
  zoom = WALLPAPER_PAN_ZOOM,
): { x: number; y: number } {
  const safeZoom = Number.isFinite(zoom) ? Math.max(1, zoom) : WALLPAPER_PAN_ZOOM
  const range = ((safeZoom - 1) / 2) * 100
  const safeX = clampPercent(x)
  const safeY = clampPercent(y)
  const round = (value: number) => Math.round(value * 1000) / 1000
  return {
    x: round(((50 - safeX) / 50) * range),
    y: round(((50 - safeY) / 50) * range),
  }
}

/**
 * 背景图层的 transform：先按焦点位置平移，再放大。
 * 放大量既提供平移余量，也避免模糊时边缘发虚。
 */
export function wallpaperTransform(x: number, y: number, extraScale = 1): string {
  const safeExtra = Number.isFinite(extraScale) ? Math.max(1, extraScale) : 1
  const zoom = Math.round(WALLPAPER_PAN_ZOOM * safeExtra * 1000) / 1000
  const pan = wallpaperPan(x, y, zoom)
  return `translate(${pan.x}%, ${pan.y}%) scale(${zoom})`
}
