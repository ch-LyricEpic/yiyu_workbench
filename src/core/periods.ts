import type { Period } from './types'

/** 一学期最多支持 24 节，避免网格无限变长。 */
export const MAX_PERIODS = 24

/** 默认作息与旧版内置课表一致。 */
export const DEFAULT_PERIODS: Period[] = [
  { start: '08:00', end: '08:45' },
  { start: '08:55', end: '09:40' },
  { start: '10:00', end: '10:45' },
  { start: '10:55', end: '11:40' },
  { start: '14:00', end: '14:45' },
  { start: '14:55', end: '15:40' },
  { start: '16:00', end: '16:45' },
  { start: '16:55', end: '17:40' },
  { start: '19:00', end: '19:45' },
  { start: '19:55', end: '20:40' },
  { start: '20:50', end: '21:35' },
  { start: '21:45', end: '22:30' },
]

export const DEFAULT_PERIOD_COUNT = DEFAULT_PERIODS.length

export function clonePeriods(periods: Period[]): Period[] {
  return periods.map((period) => ({ start: period.start, end: period.end }))
}

export function isValidTime(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false
  const [hour, minute] = value.split(':').map(Number)
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59
}

export function minutesOf(time: string): number {
  const [hour, minute] = time.split(':').map(Number)
  return (hour || 0) * 60 + (minute || 0)
}

/** 把分钟数转成 HH:MM，超出一天的部分截断到 23:59。 */
export function toTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)))
  const hour = Math.floor(clamped / 60)
  const minute = clamped % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function periodDuration(period: Period): number {
  return minutesOf(period.end) - minutesOf(period.start)
}

/** 校验并整理存储里的作息：非法、重叠或空数据都退回默认作息。 */
export function normalizePeriods(value: unknown): Period[] {
  if (!Array.isArray(value) || value.length === 0) return clonePeriods(DEFAULT_PERIODS)

  const periods: Period[] = []
  for (const item of value.slice(0, MAX_PERIODS)) {
    if (!item || typeof item !== 'object') return clonePeriods(DEFAULT_PERIODS)
    const source = item as { start?: unknown; end?: unknown }
    if (typeof source.start !== 'string' || typeof source.end !== 'string') {
      return clonePeriods(DEFAULT_PERIODS)
    }
    if (!isValidTime(source.start) || !isValidTime(source.end)) {
      return clonePeriods(DEFAULT_PERIODS)
    }
    if (minutesOf(source.end) <= minutesOf(source.start)) {
      return clonePeriods(DEFAULT_PERIODS)
    }
    periods.push({ start: source.start, end: source.end })
  }

  periods.sort((a, b) => minutesOf(a.start) - minutesOf(b.start))
  for (let index = 1; index < periods.length; index += 1) {
    if (minutesOf(periods[index].start) < minutesOf(periods[index - 1].end)) {
      return clonePeriods(DEFAULT_PERIODS)
    }
  }

  return periods
}

/** 所有节次时长一致时，编辑器可以只在「每节时长」和开始时间上操作。 */
export function isUniformPeriods(periods: Period[]): boolean {
  if (periods.length < 2) return true
  const duration = periodDuration(periods[0])
  return periods.every((period) => periodDuration(period) === duration)
}

/** 调整节数：减少时截断，增加时按上一节结束时间、时长和课间休息补足。 */
export function resizePeriods(
  current: Period[],
  target: number,
  options: { duration: number; gap: number; uniform: boolean },
): Period[] {
  const count = Math.max(1, Math.min(MAX_PERIODS, Math.floor(target) || 1))
  const next = clonePeriods(current)
  if (count <= next.length) return next.slice(0, count)

  const last = next[next.length - 1]
  const duration = options.uniform
    ? Math.max(1, options.duration)
    : last
      ? Math.max(5, periodDuration(last))
      : 45
  const gap = options.uniform ? Math.max(0, options.gap) : 10

  while (next.length < count) {
    const previous = next[next.length - 1]
    const startMinutes =
      previous && isValidTime(previous.end) ? minutesOf(previous.end) + gap : 8 * 60
    const start = toTime(startMinutes)
    next.push({ start, end: toTime(startMinutes + duration) })
  }

  return next
}

export function periodsSummary(periods: Period[]): string {
  if (periods.length === 0) return '未设置'
  const first = periods[0]
  const last = periods[periods.length - 1]
  return `${periods.length} 节 · ${first.start}–${last.end}`
}
