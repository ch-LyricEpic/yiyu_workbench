import { WEEKDAYS, parseDateKey } from './date'

const DAY_MS = 86_400_000

/** 目标日期与今天相差的日历天数：未来为正，今天为 0，过去为负。 */
export function countdownDays(dateKey: string, now = new Date()): number {
  const target = parseDateKey(dateKey)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target.getTime() - today.getTime()) / DAY_MS)
}

export function formatCountdownDate(dateKey: string): string {
  const date = parseDateKey(dateKey)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 · ${
    WEEKDAYS[(date.getDay() + 6) % 7]
  }`
}

/** 未来的日子按最近优先；已经过去的日子按离今天最近优先。 */
export function sortCountdowns<T extends { date: string }>(items: T[], now = new Date()): T[] {
  return [...items].sort((a, b) => {
    const aDays = countdownDays(a.date, now)
    const bDays = countdownDays(b.date, now)
    const aPast = aDays < 0
    const bPast = bDays < 0
    if (aPast !== bPast) return aPast ? 1 : -1
    return aPast ? bDays - aDays : aDays - bDays
  })
}
