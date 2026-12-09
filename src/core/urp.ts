import { DEFAULT_PERIOD_COUNT, MAX_PERIODS } from './periods'
import type { Course } from './types'
import { toneFromString, uid } from './utils'
import { parseWeeks, mergeWeeks } from './weeks'

/** URP 课表解析出的一门课，尚未写入本地存储。 */
export interface UrpCourseDraft {
  name: string
  teacher: string
  location: string
  /** 0 = 周一，6 = 周日。 */
  day: number
  /** 开始节次（1 起）。 */
  start: number
  /** 结束节次（含）。 */
  end: number
  weeks?: number[]
  note?: string
}

export interface UrpParseResult {
  drafts: UrpCourseDraft[]
  warnings: string[]
  format: 'grid' | 'rows' | 'none'
}

export interface UrpApplyResult {
  courses: Course[]
  added: number
  merged: number
}

const MAX_HTML_LENGTH = 4_000_000
const WEEKDAY_CHARS = '一二三四五六日'

interface CellInfo {
  text: string
  blocks: string[][]
  rowSpan: number
  colSpan: number
}

interface Grid {
  cells: (CellInfo | null)[][]
}

export function parseUrpHtml(
  html: string,
  periodCount = DEFAULT_PERIOD_COUNT,
): UrpParseResult {
  if (!html.trim()) {
    return { drafts: [], warnings: ['还没有粘贴任何内容。'], format: 'none' }
  }
  if (html.length > MAX_HTML_LENGTH) {
    return {
      drafts: [],
      warnings: ['HTML 超过 4MB。请只复制课表页面的源码，或先另存为文件再上传。'],
      format: 'none',
    }
  }
  if (typeof DOMParser === 'undefined') {
    return {
      drafts: [],
      warnings: ['当前环境无法解析 HTML，请在浏览器或桌面端中使用。'],
      format: 'none',
    }
  }

  const maxPeriod = Number.isFinite(periodCount)
    ? Math.max(1, Math.min(MAX_PERIODS, Math.floor(periodCount)))
    : DEFAULT_PERIOD_COUNT

  let doc: Document
  try {
    doc = new DOMParser().parseFromString(html, 'text/html')
  } catch {
    return { drafts: [], warnings: ['HTML 解析失败，请确认粘贴的是完整网页源码。'], format: 'none' }
  }

  const tables = Array.from(doc.querySelectorAll<HTMLTableElement>('table'))
  const warnings: string[] = []
  if (tables.length === 0) {
    warnings.push('页面里没有找到表格，可能不是课表页。')
  }

  let drafts: UrpCourseDraft[] = []
  let format: UrpParseResult['format'] = 'none'

  for (const table of tables) {
    const gridDrafts = parseGridTable(table, maxPeriod)
    if (gridDrafts.length > 0) {
      drafts.push(...gridDrafts)
      format = 'grid'
    }
  }

  if (drafts.length === 0) {
    for (const table of tables) {
      const arrowDrafts = parseArrowTable(table, maxPeriod)
      if (arrowDrafts.length > 0) {
        drafts.push(...arrowDrafts)
        format = 'rows'
      }
    }
  }

  const merged = mergeDrafts(drafts)
  if (merged.length === 0) {
    warnings.push('没有识别到课程。请确认保存的是「课表查询结果」页面，而不是登录页或首页。')
  } else if (format === 'rows') {
    warnings.push('已按「一行一门课」格式解析，教师和地点是推断值，请在预览里核对。')
  }
  if (drafts.length > merged.length) {
    warnings.push(`有 ${drafts.length - merged.length} 条重复记录已合并。`)
  }

  return { drafts: merged, warnings, format }
}

/** 把解析结果写入课程列表；同名同时间同地点的课会合并周次。 */
export function applyUrpDrafts(
  existing: Course[],
  drafts: UrpCourseDraft[],
  replace = false,
): UrpApplyResult {
  const courses = replace ? [] : existing.map((course) => ({ ...course }))
  let added = 0
  let merged = 0

  for (const draft of drafts) {
    const same = courses.find(
      (course) =>
        course.name === draft.name &&
        course.day === draft.day &&
        course.start === draft.start &&
        course.end === draft.end &&
        course.teacher === draft.teacher &&
        course.location === draft.location,
    )

    if (same) {
      same.weeks = mergeWeeks(same.weeks, draft.weeks)
      merged += 1
      continue
    }

    courses.push({
      id: uid('course'),
      name: draft.name,
      teacher: draft.teacher,
      location: draft.location,
      day: draft.day,
      start: draft.start,
      end: draft.end,
      tone: toneFromString(draft.name),
      note: draft.note ?? '',
      ...(draft.weeks && draft.weeks.length > 0 ? { weeks: [...draft.weeks] } : {}),
    })
    added += 1
  }

  return { courses, added, merged }
}

/* ---------------- 表格结构 ---------------- */

function buildGrid(table: HTMLTableElement): Grid {
  const rows = Array.from(table.rows)
  const cells: (CellInfo | null)[][] = rows.map(() => [])
  const occupied: boolean[][] = rows.map(() => [])

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    let column = 0
    for (const cell of Array.from(rows[rowIndex].cells)) {
      while (occupied[rowIndex][column]) column += 1
      const info = readCell(cell)

      for (let dr = 0; dr < info.rowSpan; dr += 1) {
        const targetRow = rowIndex + dr
        if (targetRow >= rows.length) break
        if (!cells[targetRow]) cells[targetRow] = []
        if (!occupied[targetRow]) occupied[targetRow] = []

        for (let dc = 0; dc < info.colSpan; dc += 1) {
          const targetColumn = column + dc
          if (dr === 0 && dc === 0) {
            cells[targetRow][targetColumn] = info
          } else {
            cells[targetRow][targetColumn] = null
            occupied[targetRow][targetColumn] = true
          }
        }
      }

      column += info.colSpan
    }
  }

  return { cells }
}

function readCell(cell: HTMLTableCellElement): CellInfo {
  return {
    text: normalizeText(cell.textContent),
    blocks: readBlocks(cell),
    rowSpan: Math.max(1, cell.rowSpan || 1),
    colSpan: Math.max(1, cell.colSpan || 1),
  }
}

function readBlocks(cell: HTMLTableCellElement): string[][] {
  const explicit = Array.from(cell.querySelectorAll<HTMLElement>('div.class_div'))
  const candidates =
    explicit.length > 0 ? explicit : Array.from(cell.querySelectorAll<HTMLElement>('div,section,article'))

  const matching =
    explicit.length > 0
      ? candidates
      : candidates.filter((element) => isCourseBlockText(normalizeText(element.textContent)))

  if (matching.length > 0) {
    // 优先选「第一行像课程名」的块，避免把嵌套布局里只有周次/节次的小格子当成课程。
    const named = matching.filter((element) => {
      const lines = elementLines(element)
      if (lines.length === 0) return false
      const first = lines[0]
      return !isWeekLine(first) && !isSectionLine(first) && !isNoiseName(first)
    })
    const pool = named.length > 0 ? named : matching
    // 只取最内层，避免把同一个课程的父容器重复解析。
    const innermost = pool.filter(
      (element) => !pool.some((other) => other !== element && element.contains(other)),
    )
    const blocks = innermost.map(elementLines).filter((lines) => lines.length > 0)
    if (blocks.length > 0) return blocks
  }

  const text = normalizeText(cell.textContent)
  if (isCourseBlockText(text)) return [elementLines(cell)]
  return []
}

/** 单元格/容器里是否像一门课：有节次文本，或有周次文本。 */
function isCourseBlockText(text: string): boolean {
  if (text.length <= 2) return false
  const hasSection = /\d\s*(?:[-–—~至]\s*\d)?\s*节/.test(text)
  const hasWeek = /\d/.test(text) && /周/.test(text)
  return hasSection || hasWeek
}

function elementLines(element: Element): string[] {
  const paragraphs = Array.from(element.querySelectorAll('p'))
    .map((node) => normalizeText(node.textContent))
    .filter(Boolean)
  if (paragraphs.length > 0) return paragraphs

  // 不把 HTML 重新塞回 innerHTML：直接遍历文本节点，避免创建页面里的图片/事件处理器。
  const lines: string[] = []
  let current = ''
  const flush = () => {
    const line = normalizeText(current)
    if (line) lines.push(line)
    current = ''
  }
  const blockTags = new Set([
    'p',
    'div',
    'li',
    'tr',
    'td',
    'th',
    'section',
    'article',
    'ul',
    'ol',
    'table',
    'thead',
    'tbody',
    'tfoot',
  ])

  const walk = (node: Node | string) => {
    if (typeof node === 'string') {
      current += node
      return
    }
    if (node.nodeType === 3) {
      current += node.nodeValue ?? ''
      return
    }
    if (node.nodeType !== 1) return

    const currentElement = node as Element
    const tag = currentElement.tagName.toLowerCase()
    if (tag === 'br') {
      flush()
      return
    }
    const isBlock = blockTags.has(tag)
    if (isBlock) flush()
    currentElement.childNodes.forEach((child) => walk(child))
    if (isBlock) flush()
  }

  element.childNodes.forEach((child) => walk(child))
  flush()
  return lines
}

/* ---------------- 网格课表 ---------------- */

function parseGridTable(table: HTMLTableElement, maxPeriod: number): UrpCourseDraft[] {
  const grid = buildGrid(table)
  if (grid.cells.length === 0) return []

  const headerRow = findHeaderRow(grid)
  const dayColumns = detectDayColumns(grid) ?? inferDayColumns(grid)
  if (!dayColumns || dayColumns.size === 0) return []

  const drafts: UrpCourseDraft[] = []
  let cursor = 0

  for (let rowIndex = 0; rowIndex < grid.cells.length; rowIndex += 1) {
    if (rowIndex <= headerRow) continue
    const row = grid.cells[rowIndex]
    const firstText = row.find((cell) => cell && cell.text)?.text ?? ''
    const explicit = periodFromText(firstText, maxPeriod)
    const period = explicit ?? cursor + 1
    cursor = period

    for (const [column, day] of dayColumns) {
      const cell = row[column]
      if (!cell || cell.blocks.length === 0) continue
      for (const lines of cell.blocks) {
        const draft = readBlock(lines, day, period, cell.rowSpan, maxPeriod)
        if (draft) drafts.push(draft)
      }
    }
  }

  return drafts
}

function findHeaderRow(grid: Grid): number {
  const limit = Math.min(4, grid.cells.length)
  for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
    let count = 0
    for (const cell of grid.cells[rowIndex]) {
      if (cell && weekdayFromText(cell.text) !== null) count += 1
    }
    if (count >= 5) return rowIndex
  }
  return -1
}

function detectDayColumns(grid: Grid): Map<number, number> | null {
  const map = new Map<number, number>()
  const limit = Math.min(3, grid.cells.length)

  for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
    grid.cells[rowIndex].forEach((cell, column) => {
      if (!cell) return
      const day = weekdayFromText(cell.text)
      if (day !== null && !map.has(column)) map.set(column, day)
    })
    if (map.size >= 5) break
  }

  return map.size >= 5 ? map : null
}

function inferDayColumns(grid: Grid): Map<number, number> | null {
  const width = grid.cells.reduce((max, row) => Math.max(max, row.length), 0)
  if (width < 6) return null

  // 没有表头时，按「右侧 7 列是周一到周日」推断，兼容前面有 1–2 列时间/节次的情况。
  const dayCount = Math.min(7, width - 1)
  const offset = width - dayCount
  const map = new Map<number, number>()
  for (let day = 0; day < dayCount; day += 1) map.set(offset + day, day)
  return map
}

function weekdayFromText(text: string): number | null {
  const match = text.match(/(?:星期|周|礼拜)([一二三四五六日天])/)
  if (!match) return null
  const char = match[1] === '天' ? '日' : match[1]
  const index = WEEKDAY_CHARS.indexOf(char)
  return index === -1 ? null : index
}

function periodFromText(text: string, maxPeriod: number): number | null {
  const match = text.match(/第?\s*(\d{1,2})\s*节/)
  if (match) return clampPeriod(Number(match[1]), maxPeriod)
  const bare = text.match(/^\s*(\d{1,2})\s*$/)
  if (bare) return clampPeriod(Number(bare[1]), maxPeriod)
  return null
}

function clampPeriod(value: number, maxPeriod: number): number | null {
  if (!Number.isFinite(value) || value < 1 || value > maxPeriod) return null
  return value
}

function readBlock(
  lines: string[],
  day: number,
  fallbackPeriod: number,
  rowSpan: number,
  maxPeriod: number,
): UrpCourseDraft | null {
  const clean = lines.map((line) => normalizeText(line)).filter(Boolean)
  if (clean.length === 0) return null

  let weekText = ''
  let sectionText = ''
  let teacher = ''
  let location = ''

  let name = cleanCourseName(clean[0])
  const extra: string[] = []

  // 有些打印页会把「课程名 周次 节次」塞进一行，先切出课程名前缀。
  if (name && isNoiseName(name)) {
    const marker = name.search(
      /(?:第?\s*\d{1,2}\s*(?:[-–—~至]\s*\d{1,2})?\s*节)|(?:\d{1,2}\s*(?:[-–—~至,，]\s*\d{1,2})*\s*周)/,
    )
    if (marker > 0) {
      extra.push(normalizeText(name.slice(marker)))
      name = cleanCourseName(name.slice(0, marker).replace(/[（(,，;；:：\s]+$/, ''))
    }
  }

  // 单行里可能把老师也粘在课程名后面。
  const teacherInName = name.match(/(?:^|\s)([^\s]{1,8}(?:老师|教师))$/)
  if (teacherInName) {
    teacher = teacherInName[1]
    name = normalizeText(name.slice(0, name.length - teacherInName[1].length))
  }

  if (!name || isNoiseName(name)) return null

  const rest = [...extra, ...clean.slice(1)]

  for (const line of rest) {
    const weeksInLine = extractWeekText(line)
    const sectionsInLine = extractSectionText(line)

    if (!weekText && weeksInLine) weekText = weeksInLine
    if (!sectionText && sectionsInLine) sectionText = sectionsInLine

    if (!teacher && !weeksInLine && !sectionsInLine && isTeacherLine(line)) {
      teacher = line
      continue
    }
    if (!location && !weeksInLine && !sectionsInLine && isLocationLine(line)) {
      location = line
    }

    // 同一行里「周次 + 节次 + 地点」混排时，把地点从剩余文本里挑出来。
    if (!weeksInLine && !sectionsInLine) continue
    let remainder = line
    if (weeksInLine) remainder = remainder.replace(weeksInLine, ' ')
    if (sectionsInLine) remainder = remainder.replace(sectionsInLine, ' ')
    remainder = normalizeText(remainder)
    if (!remainder) continue
    if (!teacher && isTeacherLine(remainder)) teacher = remainder
    else if (!location && isLocationLine(remainder)) location = remainder
  }

  if (!teacher) {
    const codeIndex = rest.length > 0 && looksLikeCourseCode(rest[0]) ? 1 : 0
    const candidate = rest[codeIndex] ?? ''
    if (
      candidate &&
      !extractWeekText(candidate) &&
      !extractSectionText(candidate) &&
      !isLocationLine(candidate)
    ) {
      teacher = candidate
    }
  }

  if (!location) {
    const candidate = [...rest].reverse().find((line) => {
      if (line === teacher || line === weekText || line === sectionText) return false
      if (looksLikeCourseCode(line)) return false
      if (isTeacherLine(line) || extractWeekText(line) || extractSectionText(line)) return false
      if (isCourseMetaLine(line)) return false
      return true
    })
    if (candidate) location = candidate
  }

  const sections = sectionText ? parseSections(sectionText, maxPeriod) : null
  if (sectionText && !sections) return null
  const start = sections?.start ?? fallbackPeriod
  const end = sections?.end ?? Math.min(maxPeriod, fallbackPeriod + Math.max(1, rowSpan) - 1)
  if (start < 1 || start > maxPeriod) return null

  const weeks = weekText ? parseWeeks(weekText) ?? undefined : undefined
  const note = weekText && !weeks ? `周次：${weekText}` : ''

  return {
    name,
    teacher: cleanTeacher(teacher),
    location: cleanLocation(location),
    day,
    start,
    end,
    weeks,
    note,
  }
}

/* ---------------- 行式课表 ---------------- */

function parseArrowTable(table: HTMLTableElement, maxPeriod: number): UrpCourseDraft[] {
  const drafts: UrpCourseDraft[] = []

  for (const row of Array.from(table.rows)) {
    const cells = Array.from(row.cells).map((cell) => normalizeText(cell.textContent))
    const timeIndex = cells.findIndex((text) => /[>＞]{2}/.test(text))
    if (timeIndex === -1) continue

    const parts = cells[timeIndex]
      .replace(/[＞>]{2}/g, '>>')
      .split('>>')
      .map((part) => normalizeText(part))
      .filter(Boolean)

    const weekText = parts.find((part) => isWeekLine(part)) ?? ''
    const dayText = parts.find((part) => weekdayFromText(part) !== null) ?? ''
    const sectionText = parts.find((part) => isSectionLine(part)) ?? ''
    const day = dayText ? weekdayFromText(dayText) : null
    const sections = sectionText ? parseSections(sectionText, maxPeriod) : null
    if (day === null || !sections) continue

    const candidates = cells.filter((text, index) => {
      if (index === timeIndex || !text || text.length < 2) return false
      if (isWeekLine(text) || isSectionLine(text)) return false
      if (weekdayFromText(text) !== null) return false
      if (looksLikeCourseCode(text) || isCourseMetaLine(text)) return false
      if (/^\d+(\.\d+)?$/.test(text)) return false
      return true
    })
    const name = candidates.find((text) => /[\u4e00-\u9fa5]/.test(text)) ?? candidates[0]
    if (!name) continue

    const teacher = cells.find((text) => isTeacherLine(text)) ?? ''
    const location =
      [...cells]
        .reverse()
        .find((text, reverseIndex) => {
          const index = cells.length - 1 - reverseIndex
          if (index === timeIndex || !text) return false
          if (text === name || text === teacher) return false
          if (isWeekLine(text) || isSectionLine(text) || isTeacherLine(text)) return false
          if (weekdayFromText(text) !== null) return false
          if (looksLikeCourseCode(text) || isCourseMetaLine(text)) return false
          return true
        }) ?? ''

    const weeks = weekText ? parseWeeks(weekText) : null
    drafts.push({
      name: cleanCourseName(name),
      teacher: cleanTeacher(teacher),
      location: cleanLocation(location),
      day,
      start: sections.start,
      end: sections.end,
      weeks: weeks ?? undefined,
      note: weekText && !weeks ? `周次：${weekText}` : '',
    })
  }

  return drafts
}

/* ---------------- 文本判断 ---------------- */

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
}

function cleanCourseName(value: string): string {
  return normalizeText(value)
    .replace(/^[[【（(]\s*[A-Za-z0-9._-]+\s*[\]】）)]\s*/, '')
    .replace(/^(课程名称|课程)[:：]\s*/, '')
    .trim()
    .slice(0, 40)
}

function cleanTeacher(value: string): string {
  return normalizeText(value)
    .replace(/^(任课教师|教师|老师)[:：]\s*/, '')
    .replace(/^[,，;；、\s]+|[,，;；、\s]+$/g, '')
    .slice(0, 20)
}

function cleanLocation(value: string): string {
  return normalizeText(value)
    .replace(/^(上课地点|地点|教室)[:：]\s*/, '')
    .replace(/^[,，;；、\s]+|[,，;；、\s]+$/g, '')
    .slice(0, 40)
}

function isNoiseName(name: string): boolean {
  if (/^(节次|时间|课程表|备注|上午|下午|晚上|星期|周次)$/.test(name)) return true
  if (/^第?\s*\d+\s*节/.test(name) && name.length <= 12) return true
  if (isWeekLine(name) || isSectionLine(name)) return true
  if (/^\d{1,2}:\d{2}/.test(name)) return true
  return false
}

function isWeekLine(line: string): boolean {
  if (!/\d/.test(line) || !/周/.test(line)) return false
  return !/(星期|周)[一二三四五六日天]/.test(line)
}

function extractWeekText(line: string): string {
  const match = line.match(
    /第?\s*\d[\d\s,，、\-–—~至周()（）单双]*周(?:\s*[（(]\s*[单双]\s*[）)])?/,
  )
  return match ? match[0] : ''
}

function extractSectionText(line: string): string {
  const match = line.match(/(?:第)?\s*\d{1,2}\s*(?:[-–—~至]\s*\d{1,2})?\s*节/)
  return match ? match[0] : ''
}

function isSectionLine(line: string): boolean {
  return /\d\s*(?:[-–—~至]\s*\d)?\s*节/.test(line)
}

function isTeacherLine(line: string): boolean {
  return /老师|教师|教授|讲师|助教/.test(line)
}

function isLocationLine(line: string): boolean {
  if (/楼|馆|场|室|校区|中心|基地|实验|教室/.test(line)) return true
  if (/教[一二三四五六七八九十]\s*\d/.test(line)) return true
  return /^[A-Za-z]?\d{3,4}$/.test(line)
}

function isCourseMetaLine(line: string): boolean {
  if (/^(必修|选修|限选|任选|专业选修|公共选修|考试|考查)/.test(line)) return true
  return /^\d+(\.\d+)?\s*(学分|学时)$/.test(line)
}

function looksLikeCourseCode(line: string): boolean {
  if (!line || /[\u4e00-\u9fa5]/.test(line)) return false
  if (/^\(?\d{4}[-–—]\d{4}/.test(line)) return true
  return /^[A-Za-z]{1,6}[-_]?\d{2,}/.test(line) || /^[A-Za-z0-9._-]{8,}$/.test(line)
}

function parseSections(
  text: string,
  maxPeriod: number,
): { start: number; end: number } | null {
  const match = text.match(/(?:第)?\s*(\d{1,2})\s*(?:[-–—~至]\s*(\d{1,2}))?\s*节/)
  if (!match) return null

  let start = Number(match[1])
  let end = Number(match[2] ?? match[1])
  if (start > end) [start, end] = [end, start]
  if (start < 1) start = 1
  if (end > maxPeriod) end = maxPeriod
  if (start > maxPeriod) return null

  return { start, end }
}

/* ---------------- 合并 ---------------- */

function mergeDrafts(drafts: UrpCourseDraft[]): UrpCourseDraft[] {
  const map = new Map<string, UrpCourseDraft>()

  for (const draft of drafts) {
    const key = [draft.name, draft.day, draft.start, draft.end, draft.teacher, draft.location].join('|')
    const existing = map.get(key)
    if (!existing) {
      map.set(key, { ...draft })
      continue
    }
    existing.weeks = mergeWeeks(existing.weeks, draft.weeks)
    if (draft.note && !existing.note) existing.note = draft.note
  }

  return Array.from(map.values())
}
