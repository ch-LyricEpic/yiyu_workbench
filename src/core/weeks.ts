import { isValidDateKey, parseDateKey, startOfWeek, toDateKey } from './date'

/** 一学期最多按 30 个教学周处理，超出部分忽略。 */
export const MAX_WEEKS = 30

const DAY_MS = 86_400_000

/**
 * 解析课表里的周次文本。
 *
 * 支持：
 * - `1-16周`、`第1-16周`
 * - `1-8周,10-16周`、`1-5,7,10,13-18周`
 * - `1-16周(单)`、`1-16周（双）`、`1-15单周`
 *
 * 返回排序去重后的周次数组；空文本返回 `[]`；完全无法识别返回 `null`。
 */
export function parseWeeks(input: string): number[] | null {
  const raw = input.trim()
  if (!raw) return []

  const cleaned = raw
    .replace(/\s+/g, '')
    .replace(/[，、；;]/g, ',')
    .replace(/第/g, '')
    .replace(/周/g, '')

  const tokens = cleaned.split(',').filter(Boolean)
  if (tokens.length === 0) return []

  const result = new Set<number>()

  for (const token of tokens) {
    const hasOdd = token.includes('单')
    const hasEven = token.includes('双')
    const parity = hasOdd !== hasEven ? (hasOdd ? 'odd' : 'even') : null
    const value = token.replace(/[（）()]/g, '').replace(/[单双]/g, '')
    const match = value.match(/^(\d{1,2})(?:[-–—~至](\d{1,2}))?$/)
    if (!match) return null

    let start = Number(match[1])
    let end = Number(match[2] ?? match[1])
    if (start > end) [start, end] = [end, start]

    for (let week = start; week <= end; week += 1) {
      if (week < 1 || week > MAX_WEEKS) continue
      if (parity === 'odd' && week % 2 === 0) continue
      if (parity === 'even' && week % 2 === 1) continue
      result.add(week)
    }
  }

  if (result.size === 0) return null
  return Array.from(result).sort((a, b) => a - b)
}

/**
 * 把周次数组格式化为课表里的短文本。
 * 连续的奇数周 / 偶数周会压缩成 `1-15周(单)` 的形式。
 */
export function formatWeeks(weeks?: number[]): string {
  if (!Array.isArray(weeks) || weeks.length === 0) return '每周'

  const sorted = Array.from(new Set(weeks))
    .filter((week) => Number.isInteger(week) && week >= 1)
    .sort((a, b) => a - b)
  if (sorted.length === 0) return '每周'

  const allOdd = sorted.every((week) => week % 2 === 1)
  const allEven = sorted.every((week) => week % 2 === 0)
  if (sorted.length >= 3 && (allOdd || allEven)) {
    const contiguous = sorted.every((week, index) => index === 0 || week - sorted[index - 1] === 2)
    if (contiguous) {
      return `${sorted[0]}-${sorted[sorted.length - 1]}周(${allOdd ? '单' : '双'})`
    }
  }

  const runs: string[] = []
  let runStart = sorted[0]
  let previous = sorted[0]

  for (let index = 1; index < sorted.length; index += 1) {
    const week = sorted[index]
    if (week === previous + 1) {
      previous = week
      continue
    }
    runs.push(runStart === previous ? `${runStart}` : `${runStart}-${previous}`)
    runStart = week
    previous = week
  }
  runs.push(runStart === previous ? `${runStart}` : `${runStart}-${previous}`)

  return `${runs.join(',')}周`
}

/**
 * 合并两组周次。任一组为空都表示「每周」，合并结果也就是「每周」。
 */
export function unionWeeks(a?: number[], b?: number[]): number[] | undefined {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || b.length === 0) return undefined
  return Array.from(new Set([...a, ...b])).sort((x, y) => x - y)
}

/**
 * 合并已有课程与导入课程时使用的周次规则：
 * 有具体周次的一方优先（把「每周」的旧记录收窄成导入的周次），两边都具体则取并集。
 */
export function mergeWeeks(a?: number[], b?: number[]): number[] | undefined {
  const hasA = Array.isArray(a) && a.length > 0
  const hasB = Array.isArray(b) && b.length > 0
  if (!hasA) return hasB ? Array.from(new Set(b!)).sort((x, y) => x - y) : undefined
  if (!hasB) return Array.from(new Set(a!)).sort((x, y) => x - y)
  return unionWeeks(a, b)
}

/** 生成从 start 到 end 的连续周次，范围限制在 1–MAX_WEEKS。 */
export function weeksInRange(start: number, end: number): number[] {
  const from = Math.max(1, Math.min(start, end))
  const to = Math.min(MAX_WEEKS, Math.max(start, end))
  const weeks: number[] = []
  for (let week = from; week <= to; week += 1) weeks.push(week)
  return weeks
}

/**
 * 在已有周次的范围内取单周或双周。
 * 结束周会向对应奇偶性对齐，例如 1-16 周取单周得到 1-15，再取双周会回到 2-16。
 */
export function parityWeeks(
  weeks: number[],
  parity: 'odd' | 'even',
  fallbackEnd = 16,
): number[] {
  const end = weeks.length > 0 ? Math.max(...weeks) : fallbackEnd
  const parityEnd = Math.min(
    MAX_WEEKS,
    parity === 'odd' ? (end % 2 === 1 ? end : end - 1) : end % 2 === 0 ? end : end + 1,
  )
  const next: number[] = []
  for (let week = 1; week <= parityEnd; week += 1) {
    if ((week % 2 === 1) === (parity === 'odd')) next.push(week)
  }
  return next
}

/** 两组课程是否有共同的周次；任一组为空（每周）都视为重叠。 */
export function weeksOverlap(a?: number[], b?: number[]): boolean {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || b.length === 0) return true
  const set = new Set(a)
  return b.some((week) => set.has(week))
}

/** 课程在指定教学周是否要显示；`week` 为 null 表示未启用周次过滤。 */
export function activeInWeek(weeks: number[] | undefined, week: number | null): boolean {
  if (!Array.isArray(weeks) || weeks.length === 0) return true
  if (week === null) return true
  return weeks.includes(week)
}

/**
 * 是否是「规则单双周课程」在区间内的空档周。
 * 例如 10-16 周的双周课，在第 15 周会返回 true（显示非本周课程），
 * 但在第 9 周或第 17 周返回 false（课程还没开始或已经结束）。
 */
export function isParityWeekGap(weeks: number[] | undefined, week: number | null): boolean {
  if (week === null || !Array.isArray(weeks) || weeks.length < 2) return false

  const sorted = Array.from(new Set(weeks))
    .filter((value) => Number.isInteger(value) && value >= 1)
    .sort((a, b) => a - b)
  if (sorted.length < 2 || sorted.includes(week)) return false

  const parity = sorted[0] % 2
  for (let index = 0; index < sorted.length; index += 1) {
    if (sorted[index] % 2 !== parity) return false
    if (index > 0 && sorted[index] - sorted[index - 1] !== 2) return false
  }

  return week >= sorted[0] && week <= sorted[sorted.length - 1]
}

/**
 * 计算某个日期是第几个教学周。
 * `semesterStart` 是第 1 教学周的周一；未设置或格式错误时返回 null。
 * 开学前返回 0 或负数，调用方可以据此显示「开学前」。
 */
export function teachingWeekFor(date: Date, semesterStart: string): number | null {
  if (!isValidDateKey(semesterStart)) return null
  const start = parseDateKey(semesterStart)
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.round((day.getTime() - start.getTime()) / DAY_MS)
  return Math.floor(diffDays / 7) + 1
}

/** 本周周一，用作「第 1 教学周」的默认值。 */
export function semesterStartDefault(): string {
  return toDateKey(startOfWeek())
}
