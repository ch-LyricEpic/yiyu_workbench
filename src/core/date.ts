const DAY_MS = 86_400_000

export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const
export const WEEKDAYS_LONG = [
  '星期一',
  '星期二',
  '星期三',
  '星期四',
  '星期五',
  '星期六',
  '星期日',
] as const

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function todayKey(): string {
  return toDateKey(new Date())
}

export function parseDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, (month ?? 1) - 1, day ?? 1)
}

export function addDays(date: Date, amount: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

export function addDaysKey(amount: number, from = new Date()): string {
  return toDateKey(addDays(from, amount))
}

export function startOfWeek(date = new Date()): Date {
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const monday = addDays(date, diff)
  monday.setHours(0, 0, 0, 0)
  return monday
}

export function weekDates(base = new Date()): Date[] {
  const monday = startOfWeek(base)
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

export function isoWeekNumber(date = new Date()): number {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const dayNumber = (target.getDay() + 6) % 7
  target.setDate(target.getDate() - dayNumber + 3)
  const firstThursday = new Date(target.getFullYear(), 0, 4)
  const firstDayNumber = (firstThursday.getDay() + 6) % 7
  firstThursday.setDate(firstThursday.getDate() - firstDayNumber + 3)
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * DAY_MS))
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function formatMonthDay(date = new Date()): string {
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function formatWeekRange(base = new Date()): string {
  const days = weekDates(base)
  const first = days[0]
  const last = days[6]
  if (first.getMonth() === last.getMonth()) {
    return `${first.getMonth() + 1}月${first.getDate()}日 – ${last.getDate()}日`
  }
  return `${first.getMonth() + 1}月${first.getDate()}日 – ${last.getMonth() + 1}月${last.getDate()}日`
}

export function formatTodayLong(date = new Date()): string {
  return `${date.getMonth() + 1}月${date.getDate()}日 · ${WEEKDAYS_LONG[(date.getDay() + 6) % 7]}`
}

export function greeting(date = new Date()): string {
  const hour = date.getHours()
  if (hour < 5) return '夜深了'
  if (hour < 9) return '早上好'
  if (hour < 12) return '上午好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  if (hour < 23) return '晚上好'
  return '夜深了'
}

export function formatClock(date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

export function dayIndexMondayFirst(date = new Date()): number {
  return (date.getDay() + 6) % 7
}

export function formatDue(due: string, now = new Date()): string {
  const target = parseDateKey(due)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diff = Math.round((target.getTime() - today.getTime()) / DAY_MS)
  if (diff < -1) return `已逾期 ${Math.abs(diff)} 天`
  if (diff === -1) return '昨天'
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  if (diff === 2) return '后天'
  if (diff > 2 && diff < 7) return WEEKDAYS[(target.getDay() + 6) % 7]
  return `${target.getMonth() + 1}月${target.getDate()}日`
}

export function isOverdue(due: string, now = new Date()): boolean {
  return parseDateKey(due).getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
}

export function relativeTime(input: string, now = new Date()): string {
  const date = new Date(input)
  const diff = now.getTime() - date.getTime()
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} 天前`
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = parseDateKey(value)
  return !Number.isNaN(date.getTime()) && toDateKey(date) === value
}
