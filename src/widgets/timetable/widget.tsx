import { ArrowRight, CalendarDays, Clock3, MapPin, Plus } from 'lucide-react'
import { WEEKDAYS, dayIndexMondayFirst, formatMonthDay } from '../../core/date'
import { STORE_KEYS, useStoredState } from '../../core/storage'
import type { Course, Settings, WidgetDefinition, WidgetProps } from '../../core/types'
import { useNow } from '../../core/useNow'
import { activeInWeek, teachingWeekFor } from '../../core/weeks'
import { createSeedData } from '../../data/seed'
import { coursesForDay, courseFitsPeriods, courseTimeLabel, isCourseNow, nextCourse } from '../schedule'

function TimetableWidget({ onNavigate }: WidgetProps) {
  const [courses] = useStoredState<Course[]>(STORE_KEYS.courses, createSeedData().courses)
  const [settings] = useStoredState<Settings>(STORE_KEYS.settings, createSeedData().settings)
  const now = useNow(30_000)
  const today = dayIndexMondayFirst(now)
  const periods = settings.periods
  const teachingWeek = teachingWeekFor(now, settings.semesterStart)
  const activeCourses = courses.filter(
    (course) => activeInWeek(course.weeks, teachingWeek) && courseFitsPeriods(course, periods),
  )
  const todayCourses = coursesForDay(activeCourses, today)
  const upNext = nextCourse(activeCourses, now, periods)
  const nextIsToday = upNext ? upNext.day === today : false
  const beforeSemester = teachingWeek !== null && teachingWeek < 1

  return (
    <>
      <div className="widget-meta-row">
        <span>
          {WEEKDAYS[today]} · {formatMonthDay(now)}
          {teachingWeek !== null && teachingWeek >= 1 ? ` · 第 ${teachingWeek} 周` : ''}
        </span>
        <span>{todayCourses.length > 0 ? `${todayCourses.length} 节课` : '无课'}</span>
      </div>

      {todayCourses.length === 0 ? (
        <div className="widget-empty">
          <CalendarDays size={22} strokeWidth={1.6} />
          <div>
            <div style={{ color: 'var(--label-secondary)', fontWeight: 500 }}>
              {beforeSemester ? '还没有开学' : '今天没有课'}
            </div>
            {upNext ? (
              <div style={{ marginTop: 5 }}>
                最近一节 · {WEEKDAYS[upNext.day]} {upNext.name}
                <br />
                {courseTimeLabel(upNext, periods)} · {upNext.location || '地点待定'}
              </div>
            ) : (
              <div style={{ marginTop: 5 }}>给自己留了一点空白。</div>
            )}
          </div>
        </div>
      ) : (
        <div className="schedule-widget-list">
          {todayCourses.slice(0, 4).map((course) => {
            const active = isCourseNow(course, now, periods)
            return (
              <div className="schedule-widget-row" data-active={active} key={course.id}>
                <div className="schedule-widget-time">
                  <span>{courseTimeLabel(course, periods).split(' – ')[0]}</span>
                  <small>{courseTimeLabel(course, periods).split(' – ')[1]}</small>
                </div>
                <span className="tone-bar" data-tone={course.tone} />
                <div className="schedule-widget-info">
                  <div className="schedule-widget-name">
                    {course.name}
                    {active ? <span className="live-pill">进行中</span> : null}
                  </div>
                  <div className="schedule-widget-sub">
                    {course.location ? (
                      <span>
                        <MapPin size={10} strokeWidth={1.8} />
                        {course.location}
                      </span>
                    ) : null}
                    {course.teacher ? <span>{course.teacher}</span> : null}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="widget-footer-row">
        <button type="button" className="widget-quiet-button" onClick={() => onNavigate('/timetable?new=1')}>
          <Plus size={12} strokeWidth={2} />
          添加课程
        </button>
        <button type="button" className="widget-quiet-button" onClick={() => onNavigate('/timetable')}>
          {nextIsToday && upNext ? (
            <>
              <Clock3 size={12} strokeWidth={1.8} />
              下一节 {upNext.name}
            </>
          ) : (
            <>
              查看课程表
              <ArrowRight size={12} strokeWidth={1.8} />
            </>
          )}
        </button>
      </div>
    </>
  )
}

export const definition: WidgetDefinition = {
  id: 'timetable',
  title: '今日课程',
  description: '今天要上的课与下一节安排',
  icon: CalendarDays,
  defaultSpan: 5,
  component: TimetableWidget,
}
