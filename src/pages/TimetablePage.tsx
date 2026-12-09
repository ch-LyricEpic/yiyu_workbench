import { useMemo, useState } from 'react'
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Plus,
  Settings2,
  Upload,
  UserRound,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { CourseEditor, type CourseDraft } from '../components/CourseEditor'
import { PageHeader } from '../components/PageHeader'
import { TimetableSettingsDialog } from '../components/TimetableSettingsDialog'
import { UrpImportDialog } from '../components/UrpImportDialog'
import {
  WEEKDAYS,
  addDays,
  formatWeekRange,
  isSameDay,
  isoWeekNumber,
  toDateKey,
  weekDates,
} from '../core/date'
import { STORE_KEYS, useStoredState } from '../core/storage'
import type { Course, Settings } from '../core/types'
import { useNow } from '../core/useNow'
import { activeInWeek, isParityWeekGap, teachingWeekFor } from '../core/weeks'
import { createSeedData } from '../data/seed'
import {
  courseFitsPeriods,
  courseTimeLabel,
  coursesForDay,
  currentPeriodIndex,
  isCourseNow,
  minutesOf,
  periodLabel,
} from '../widgets/schedule'

const PERIOD_HEIGHT = 64

export function TimetablePage() {
  const seed = useMemo(() => createSeedData(), [])
  const [courses] = useStoredState<Course[]>(STORE_KEYS.courses, seed.courses)
  const [settings, setSettings] = useStoredState<Settings>(STORE_KEYS.settings, seed.settings)
  const [params, setParams] = useSearchParams()
  const [baseDate, setBaseDate] = useState(() => new Date())
  const [editing, setEditing] = useState<Course | null>(null)
  const [draft, setDraft] = useState<CourseDraft | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const now = useNow(30_000)
  const openFromQuery = params.get('new') === '1'
  const days = weekDates(baseDate)
  const visibleDays = settings.showWeekends ? days : days.slice(0, 5)
  const today = new Date()
  const currentWeek = weekDates()
  const isThisWeek = toDateKey(currentWeek[0]) === toDateKey(days[0])
  const teachingWeek = teachingWeekFor(baseDate, settings.semesterStart)
  const periods = settings.periods
  const periodCount = periods.length
  const inRange = (course: Course) => courseFitsPeriods(course, periods)
  const inWeek = (course: Course) => activeInWeek(course.weeks, teachingWeek)
  const isOffWeek = (course: Course) =>
    !inWeek(course) && isParityWeekGap(course.weeks, teachingWeek)
  const weekCourses = courses.filter(
    (course) => course.day < visibleDays.length && inRange(course) && inWeek(course),
  )
  const offWeekCount = courses.filter(
    (course) => course.day < visibleDays.length && inRange(course) && isOffWeek(course),
  ).length
  const outOfRange = courses.filter((course) => !inRange(course)).length
  const totalPeriods = weekCourses.reduce(
    (sum, course) => sum + (course.end - course.start + 1),
    0,
  )
  const hours =
    weekCourses.reduce((sum, course) => {
      for (let index = course.start; index <= course.end; index += 1) {
        const period = periods[index - 1]
        if (period) sum += Math.max(0, minutesOf(period.end) - minutesOf(period.start))
      }
      return sum
    }, 0) / 60
  const nowPeriod = currentPeriodIndex(now, periods)
  const weekLabel =
    teachingWeek === null
      ? `第 ${isoWeekNumber(baseDate)} 周`
      : teachingWeek >= 1
        ? `第 ${teachingWeek} 教学周`
        : '开学前'
  const hasWeekData = courses.some((course) => course.weeks && course.weeks.length > 0)

  const closeEditor = () => {
    setEditing(null)
    setDraft(null)
    if (params.has('new')) {
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
  }

  const openNew = (draftValue?: CourseDraft) => {
    setEditing(null)
    setDraft(draftValue ?? null)
    const next = new URLSearchParams(params)
    next.set('new', '1')
    setParams(next, { replace: true })
  }

  const openEdit = (course: Course) => {
    setEditing(course)
    setDraft(null)
    if (params.has('new')) {
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
  }

  const moveWeek = (offset: number) => setBaseDate((current) => addDays(current, offset * 7))

  const nowLineTop = (() => {
    if (nowPeriod === null) return null
    const period = periods[nowPeriod - 1]
    if (!period) return null
    const start = minutesOf(period.start)
    const end = minutesOf(period.end)
    const minutes = now.getHours() * 60 + now.getMinutes()
    const fraction = Math.max(0, Math.min(1, (minutes - start) / Math.max(1, end - start)))
    return (nowPeriod - 1) * PERIOD_HEIGHT + fraction * PERIOD_HEIGHT
  })()

  return (
    <div className="page">
      <PageHeader
        eyebrow="Timetable"
        title="课程表"
        subtitle={`${formatWeekRange(baseDate)} · ${weekLabel} · 点击空白格可以快速添加。`}
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(true)}>
              <Upload size={14} strokeWidth={1.9} />
              从 URP 导入
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openNew()}>
              <CalendarPlus size={14} strokeWidth={1.9} />
              添加课程
            </button>
          </>
        }
      />

      <div className="timetable-toolbar">
        <div className="week-nav">
          <button
            type="button"
            className="icon-btn"
            onClick={() => moveWeek(-1)}
            aria-label="上一周"
          >
            <ChevronLeft size={17} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="week-nav-label"
            onClick={() => setBaseDate(new Date())}
            title="回到本周"
          >
            {formatWeekRange(baseDate)}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => moveWeek(1)}
            aria-label="下一周"
          >
            <ChevronRight size={17} strokeWidth={1.8} />
          </button>
          {!isThisWeek ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setBaseDate(new Date())}
            >
              回到本周
            </button>
          ) : (
            <span className="week-current">本周</span>
          )}
          <span className="week-current">{weekLabel}</span>
        </div>

        <div className="timetable-summary">
          <span>
            <strong>{weekCourses.length}</strong> 门课
          </span>
          <span className="timetable-summary-sep" />
          <span>
            <strong>{totalPeriods}</strong> 节 · 约 <strong>{hours.toFixed(1)}</strong> 小时
          </span>
          {offWeekCount > 0 ? (
            <>
              <span className="timetable-summary-sep" />
              <span className="tt-offweek-chip">非本周 {offWeekCount} 门</span>
            </>
          ) : null}
          <span className="timetable-summary-sep" />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 size={13} strokeWidth={1.8} />
            课表设置
          </button>
          <span className="timetable-summary-sep" />
          <label className="inline-switch">
            <span>周末</span>
            <span className="switch">
              <input
                type="checkbox"
                checked={settings.showWeekends}
                onChange={(event) =>
                  setSettings((current) => ({ ...current, showWeekends: event.target.checked }))
                }
                aria-label="显示周末"
              />
              <span className="switch-track" />
            </span>
          </label>
        </div>
      </div>

      {weekCourses.length === 0 ? (
        <div className="tt-empty-note">
          <Clock3 size={14} strokeWidth={1.8} />
          <span>
            {teachingWeek !== null && teachingWeek < 1
              ? '这个学期还没有开始。可以切换到之后的周，或检查设置里的第 1 教学周日期。'
              : offWeekCount > 0
                ? '这一周没有安排课程；半透明卡片是非本周课程。'
                : '这一周还没有课程。点击任意空白格、从 URP 导入，或使用「添加课程」开始。'}
          </span>
        </div>
      ) : null}

      {hasWeekData && teachingWeek === null ? (
        <div className="tt-empty-note">
          <Clock3 size={14} strokeWidth={1.8} />
          <span>部分课程带有周次信息。到「课表设置」填写开学日期后，会按教学周显示。</span>
        </div>
      ) : null}

      {outOfRange > 0 ? (
        <div className="tt-empty-note">
          <Clock3 size={14} strokeWidth={1.8} />
          <span>
            有 {outOfRange} 门课程的节次超出当前课表的 {periodCount} 节，已暂时隐藏（数据保留）。
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setSettingsOpen(true)}
          >
            调整节次
          </button>
        </div>
      ) : null}

      <div className="tt-scroll">
        <div
          className="tt-grid"
          style={
            {
              '--day-count': visibleDays.length,
              '--period-height': `${PERIOD_HEIGHT}px`,
              '--period-count': periodCount,
            } as React.CSSProperties
          }
        >
          <div className="tt-corner">
            <span>节次</span>
          </div>
          {visibleDays.map((date, index) => {
            const isToday = isSameDay(date, today)
            return (
              <div className="tt-day-head" data-today={isToday} key={toDateKey(date)}>
                <span className="tt-weekday">{WEEKDAYS[index]}</span>
                <span className="tt-date">{date.getDate()}</span>
                {isToday ? <span className="tt-today-dot" /> : null}
              </div>
            )
          })}

          <div className="tt-time-col">
            {periods.map((period, index) => (
              <div className="tt-time-cell" key={`${period.start}-${index}`}>
                <span className="tt-period-no">{index + 1}</span>
                <span className="tt-period-time">{period.start}</span>
              </div>
            ))}
          </div>

          {visibleDays.map((date, dayIndex) => {
            const dayCourses = coursesForDay(courses, dayIndex)
              .filter((course) => inRange(course) && (inWeek(course) || isOffWeek(course)))
              .sort((a, b) => Number(inWeek(a)) - Number(inWeek(b)))
            const isToday = isSameDay(date, today)
            return (
              <div className="tt-day-col" data-today={isToday} key={`col-${toDateKey(date)}`}>
                <div
                  className="tt-slot-layer"
                  style={{ gridTemplateRows: `repeat(${periodCount}, var(--period-height))` }}
                >
                  {Array.from({ length: periodCount }, (_, index) => (
                    <button
                      type="button"
                      className="tt-slot"
                      key={index}
                      onClick={() =>
                        openNew({
                          day: dayIndex,
                          start: index + 1,
                          end: index + 1,
                        })
                      }
                      aria-label={`${WEEKDAYS[dayIndex]} 第 ${index + 1} 节，添加课程`}
                    >
                      <Plus size={12} strokeWidth={2} />
                    </button>
                  ))}
                </div>

                {dayCourses.map((course) => {
                  const thisWeek = inWeek(course)
                  const offWeek = isOffWeek(course)
                  const active = thisWeek && isCourseNow(course, now, periods)
                  const length = course.end - course.start + 1
                  return (
                    <button
                      type="button"
                      className="tt-course"
                      data-tone={course.tone}
                      data-active={active}
                      data-short={length === 1}
                      data-offweek={offWeek}
                      key={course.id}
                      onClick={() => openEdit(course)}
                      title={offWeek ? '非本周课程，点击编辑' : undefined}
                      style={{
                        top: (course.start - 1) * PERIOD_HEIGHT + 3,
                        height: length * PERIOD_HEIGHT - 6,
                      }}
                      aria-label={`${course.name}${course.teacher ? `，${course.teacher}` : ''}，${periodLabel(course)}，${courseTimeLabel(course, periods)}${offWeek ? '，非本周课程' : ''}`}
                    >
                      <span className="tt-course-name">{course.name}</span>
                      {course.teacher ? (
                        <span className="tt-course-teacher">
                          <UserRound size={10.5} strokeWidth={1.8} />
                          <span>{course.teacher}</span>
                        </span>
                      ) : null}
                      {length > 1 ? (
                        <>
                          <span className="tt-course-meta">
                            <MapPin size={10.5} strokeWidth={1.8} />
                            {course.location || '地点待定'}
                          </span>
                          <span className="tt-course-time">{courseTimeLabel(course, periods)}</span>
                          {active ? <span className="tt-course-live">进行中</span> : null}
                        </>
                      ) : null}
                      {offWeek ? (
                        <span className="tt-course-mask" aria-hidden="true">
                          非本周课程
                        </span>
                      ) : null}
                    </button>
                  )
                })}

                {isToday && nowLineTop !== null ? (
                  <div className="tt-now-line" style={{ top: nowLineTop }}>
                    <span />
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>

      <div className="tt-legend">
        <span>点击课程编辑 · 点击空白格添加</span>
        <span className="tt-legend-tip">
          <Clock3 size={11} strokeWidth={1.8} />
          {offWeekCount > 0 ? '半透明遮罩为非本周课程' : `${periodCount} 节 · 时间见左侧`}
        </span>
      </div>

      <CourseEditor
        open={openFromQuery || editing !== null}
        course={editing}
        draft={draft}
        onClose={closeEditor}
      />

      <UrpImportDialog open={importOpen} onClose={() => setImportOpen(false)} />
      <TimetableSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}
