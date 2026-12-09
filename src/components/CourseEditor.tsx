import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { WEEKDAYS } from '../core/date'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { Course, Settings, Tone } from '../core/types'
import { uid } from '../core/utils'
import { createSeedData } from '../data/seed'
import { formatWeeks, weeksInRange, weeksOverlap } from '../core/weeks'
import { courseTimeLabel } from '../widgets/schedule'
import { TONE_HEX } from './AppIcon'
import { Modal } from './Modal'
import { WeekPicker } from './WeekPicker'

const TONES: Tone[] = ['blue', 'violet', 'teal', 'amber', 'rose', 'green', 'neutral']

export interface CourseDraft {
  day: number
  start: number
  end: number
}

interface CourseEditorProps {
  open: boolean
  course?: Course | null
  draft?: CourseDraft | null
  onClose: () => void
}

interface FormState {
  name: string
  teacher: string
  location: string
  day: number
  start: number
  end: number
  tone: Tone
  note: string
}

const emptyForm: FormState = {
  name: '',
  teacher: '',
  location: '',
  day: 0,
  start: 1,
  end: 2,
  tone: 'blue',
  note: '',
}

export function CourseEditor({ open, course, draft, onClose }: CourseEditorProps) {
  const [courses, setCourses] = useStoredState<Course[]>(STORE_KEYS.courses, createSeedData().courses)
  const [settings] = useStoredState<Settings>(STORE_KEYS.settings, createSeedData().settings)
  const periods = settings.periods
  const [form, setForm] = useState<FormState>(emptyForm)
  const [everyWeek, setEveryWeek] = useState(true)
  const [weeks, setWeeks] = useState<number[]>(() => weeksInRange(1, 16))
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setConfirmDelete(false)
    if (course) {
      setForm({
        name: course.name,
        teacher: course.teacher,
        location: course.location,
        day: course.day,
        start: course.start,
        end: course.end,
        tone: course.tone,
        note: course.note,
      })
      const hasWeeks = Boolean(course.weeks && course.weeks.length > 0)
      setEveryWeek(!hasWeeks)
      setWeeks(hasWeeks ? [...course.weeks!] : weeksInRange(1, 16))
    } else {
      const count = Math.max(1, periods.length)
      const start = Math.min(Math.max(1, draft?.start ?? 1), count)
      const end = Math.min(Math.max(start, draft?.end ?? start + 1), count)
      setForm({
        ...emptyForm,
        day: draft?.day ?? 0,
        start,
        end,
        tone: 'blue',
      })
      setEveryWeek(true)
      setWeeks(weeksInRange(1, 16))
    }
  }, [open, course, draft, periods.length])

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const handleStartChange = (start: number) => {
    setForm((current) => ({
      ...current,
      start,
      end: Math.max(current.end, start),
    }))
  }

  const handleSubmit = () => {
    const name = form.name.trim()
    if (!name) {
      setError('先填写课程名称。')
      return
    }
    if (form.end < form.start) {
      setError('结束节次不能早于开始节次。')
      return
    }
    if (form.start > periods.length || form.end > periods.length) {
      setError(`当前课表只有 ${periods.length} 节，请先在「课表设置」里增加节数。`)
      return
    }

    if (!everyWeek && weeks.length === 0) {
      setError('至少选择一周，或切换为「每周」。')
      return
    }
    const selectedWeeks = everyWeek ? undefined : weeks

    const conflict = courses.find(
      (item) =>
        item.id !== course?.id &&
        item.day === form.day &&
        form.start <= item.end &&
        form.end >= item.start &&
        weeksOverlap(selectedWeeks, item.weeks),
    )
    if (conflict) {
      const conflictWeeks = conflict.weeks?.length ? `（${formatWeeks(conflict.weeks)}）` : ''
      setError(`这个时间和「${conflict.name}」${conflictWeeks}重叠了，请调整节次或周次。`)
      return
    }
    const next: Course = {
      id: course?.id ?? uid('course'),
      name,
      teacher: form.teacher.trim(),
      location: form.location.trim(),
      day: form.day,
      start: form.start,
      end: form.end,
      tone: form.tone,
      note: form.note.trim(),
      ...(selectedWeeks && selectedWeeks.length > 0 ? { weeks: selectedWeeks } : {}),
    }
    if (course) {
      setCourses((current) => current.map((item) => (item.id === course.id ? next : item)))
      toast('课程已更新')
    } else {
      setCourses((current) => [...current, next])
      toast('课程已添加')
    }
    onClose()
  }

  const handleDelete = () => {
    if (!course) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setCourses((current) => current.filter((item) => item.id !== course.id))
    toast('课程已删除')
    onClose()
  }

  const time = courseTimeLabel({ start: form.start, end: form.end }, periods)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={course ? '编辑课程' : '添加课程'}
      subtitle={course ? '调整这门课的时间与信息。' : '点选时间，课程会出现在周表里。'}
      footerSpread={Boolean(course)}
      footer={
        <>
          {course ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleDelete}
              onBlur={() => setConfirmDelete(false)}
            >
              <Trash2 size={14} strokeWidth={1.8} />
              {confirmDelete ? '再点一次确认删除' : '删除'}
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSubmit}>
              {course ? '保存修改' : '添加课程'}
            </button>
          </div>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 17 }}>
        <div className="field">
          <label className="field-label" htmlFor="course-name">
            课程名称
          </label>
          <input
            id="course-name"
            className="input"
            data-autofocus
            value={form.name}
            onChange={(event) => setField('name', event.target.value)}
            placeholder="例如：高等数学"
            maxLength={30}
          />
        </div>

        <div className="form-grid">
          <div className="field">
            <label className="field-label" htmlFor="course-teacher">
              老师
              <span className="field-hint">可选</span>
            </label>
            <input
              id="course-teacher"
              className="input"
              value={form.teacher}
              onChange={(event) => setField('teacher', event.target.value)}
              placeholder="陈老师"
              maxLength={20}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="course-location">
              地点
              <span className="field-hint">可选</span>
            </label>
            <input
              id="course-location"
              className="input"
              value={form.location}
              onChange={(event) => setField('location', event.target.value)}
              placeholder="教一 203"
              maxLength={24}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="course-day">
              星期
            </label>
            <select
              id="course-day"
              className="select"
              value={form.day}
              onChange={(event) => setField('day', Number(event.target.value))}
            >
              {WEEKDAYS.map((label, index) => (
                <option key={label} value={index}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <span className="field-label">节次</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <select
                className="select"
                style={{ flex: '1 1 0', width: 0 }}
                value={form.start}
                onChange={(event) => handleStartChange(Number(event.target.value))}
                aria-label="开始节次"
              >
                {periods.map((period, index) => (
                  <option key={`${period.start}-${index}`} value={index + 1}>
                    第 {index + 1} 节
                  </option>
                ))}
              </select>
              <span style={{ color: 'var(--label-caption)' }}>–</span>
              <select
                className="select"
                style={{ flex: '1 1 0', width: 0 }}
                value={form.end}
                onChange={(event) => setField('end', Number(event.target.value))}
                aria-label="结束节次"
              >
                {Array.from({ length: periods.length }, (_, index) => index + 1)
                  .filter((index) => index >= form.start)
                  .map((index) => (
                    <option key={index} value={index}>
                      第 {index} 节
                    </option>
                  ))}
              </select>
            </div>
            <span className="field-hint">{time}</span>
          </div>

          <div className="field span-2">
            <span className="field-label">周次</span>
            <WeekPicker
              everyWeek={everyWeek}
              weeks={weeks}
              onEveryWeekChange={setEveryWeek}
              onWeeksChange={setWeeks}
            />
          </div>
        </div>

        <div className="field">
          <span className="field-label">颜色</span>
          <div style={{ display: 'flex', gap: 8, paddingTop: 2 }}>
            {TONES.map((tone) => (
              <button
                key={tone}
                type="button"
                aria-label={`颜色 ${tone}`}
                aria-pressed={form.tone === tone}
                onClick={() => setField('tone', tone)}
                style={{
                  width: 26,
                  height: 18,
                  border: '0.5px solid var(--border-l2)',
                  borderRadius: 6,
                  background: TONE_HEX[tone],
                  boxShadow:
                    form.tone === tone
                      ? `0 0 0 2px var(--bg-card), 0 0 0 3.5px ${TONE_HEX[tone]}`
                      : 'none',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="course-note">
            备注
            <span className="field-hint">可选</span>
          </label>
          <textarea
            id="course-note"
            className="textarea"
            value={form.note}
            onChange={(event) => setField('note', event.target.value)}
            placeholder="章节、作业或想记下的事…"
            maxLength={200}
          />
        </div>

        {error ? <p className="form-error">{error}</p> : null}
      </div>
    </Modal>
  )
}
