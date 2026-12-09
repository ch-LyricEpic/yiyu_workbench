export const UI_SCALES = [90, 100, 110, 125, 150] as const

/** 把外部数据里的缩放比例收敛到设置页提供的档位。 */
export function normalizeUiScale(value: unknown): number {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 100
  const clamped = Math.min(150, Math.max(90, numeric))
  return UI_SCALES.reduce(
    (closest, current) =>
      Math.abs(current - clamped) < Math.abs(closest - clamped) ? current : closest,
    100,
  )
}
