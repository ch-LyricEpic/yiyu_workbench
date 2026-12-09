import { DEFAULT_PERIODS, minutesOf } from '../core/periods'
import type { Course, Period } from '../core/types'

export type { Period }

/** 旧版内置作息，仅作为默认值使用；实际课表以设置里的 periods 为准。 */
export const PERIODS = DEFAULT_PERIODS

export { minutesOf }

export function periodLabel(course: Pick<Course, 'start' | 'end'>): string {
  if (course.start === course.end) return `第 ${course.start} 节`
  return `第 ${course.start}–${course.end} 节`
}

export function courseTimeLabel(
  course: Pick<Course, 'start' | 'end'>,
  periods: Period[] = PERIODS,
): string {
  const start = periods[course.start - 1]?.start ?? ''
  const end = periods[course.end - 1]?.end ?? ''
  return `${start} – ${end}`
}

export function coursesForDay(courses: Course[], day: number): Course[] {
  return courses
    .filter((course) => course.day === day)
    .slice()
    .sort((a, b) => a.start - b.start || a.end - b.end)
}

/** 课程是否落在当前作息的节次范围内。 */
export function courseFitsPeriods(
  course: Pick<Course, 'start' | 'end'>,
  periods: Period[],
): boolean {
  return (
    periods.length > 0 &&
    course.start >= 1 &&
    course.end >= course.start &&
    course.end <= periods.length
  )
}

export function currentPeriodIndex(now = new Date(), periods: Period[] = PERIODS): number | null {
  const minutes = now.getHours() * 60 + now.getMinutes()
  const found = periods.findIndex(
    (period) => minutes >= minutesOf(period.start) && minutes < minutesOf(period.end),
  )
  return found === -1 ? null : found + 1
}

export function nextCourse(
  courses: Course[],
  now = new Date(),
  periods: Period[] = PERIODS,
): Course | null {
  const day = (now.getDay() + 6) % 7
  const minutes = now.getHours() * 60 + now.getMinutes()
  const today = coursesForDay(courses, day)
  const upcoming = today.find(
    (course) => minutesOf(periods[course.start - 1]?.start ?? '23:59') > minutes,
  )
  if (upcoming) return upcoming
  for (let offset = 1; offset <= 7; offset += 1) {
    const nextDay = (day + offset) % 7
    const list = coursesForDay(courses, nextDay)
    if (list.length > 0) return list[0]
  }
  return null
}

export function isCourseNow(
  course: Course,
  now = new Date(),
  periods: Period[] = PERIODS,
): boolean {
  if ((now.getDay() + 6) % 7 !== course.day) return false
  const minutes = now.getHours() * 60 + now.getMinutes()
  const start = minutesOf(periods[course.start - 1]?.start ?? '23:59')
  const end = minutesOf(periods[course.end - 1]?.end ?? '23:59')
  return minutes >= start && minutes < end
}

export function courseDayOffset(course: Course, now = new Date()): number {
  const today = (now.getDay() + 6) % 7
  return (course.day - today + 7) % 7
}
