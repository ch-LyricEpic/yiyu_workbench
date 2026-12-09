import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Modal } from './Modal'
import { isValidDateKey } from '../core/date'
import {
  DEFAULT_PERIODS,
  MAX_PERIODS,
  clonePeriods,
  isUniformPeriods,
  isValidTime,
  minutesOf,
  periodDuration,
  periodsSummary,
  resizePeriods,
  toTime,
} from '../core/periods'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { Course, Period, Settings } from '../core/types'
import { semesterStartDefault, teachingWeekFor } from '../core/weeks'
import { defaultSettings } from '../data/seed'
import { courseFitsPeriods } from '../widgets/schedule'

interface TimetableSettingsDialogProps {
  open: boolean
  onClose: () => void
}

type Mode = 'uniform' | 'custom'

function addToStart(start: string, minutes: number): string {
  if (!isValidTime(start)) return ''
  return toTime(minutesOf(start) + minutes)
}

export function TimetableSettingsDialog({ open, onClose }: TimetableSettingsDialogProps) {
  const [settings, setSettings] = useStoredState<Settings>(STORE_KEYS.settings, defaultSettings)
  const [courses] = useStoredState<Course[]>(STORE_KEYS.courses, [])
  const [periods, setPeriods] = useState<Period[]>(() => clonePeriods(settings.periods))
  const [count, setCount] = useState(settings.periods.length)
  const [countText, setCountText] = useState(String(settings.periods.length))
  const [mode, setMode] = useState<Mode>('uniform')
  const [duration, setDuration] = useState(45)
  const [breakMinutes, setBreakMinutes] = useState(10)
  const [semesterStart, setSemesterStart] = useState(settings.semesterStart)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const initial = clonePeriods(settings.periods)
    const uniform = isUniformPeriods(initial)
    setPeriods(initial)
    setCount(initial.length)
    setCountText(String(initial.length))
    setMode(uniform ? 'uniform' : 'custom')
    setDuration(
      uniform && initial[0]
        ? Math.min(180, Math.max(1, periodDuration(initial[0])))
        : 45,
    )
    setBreakMinutes(
      uniform && initial.length > 1
        ? Math.min(120, Math.max(0, minutesOf(initial[1].start) - minutesOf(initial[0].end)))
        : 10,
    )
    setSemesterStart(settings.semesterStart)
    setError('')
    // 只在打开时读取一次，避免编辑过程中被设置变化重置。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const commitCount = () => {
    const parsed = Number.parseInt(countText, 10)
    const nextCount = Number.isFinite(parsed)
      ? Math.max(1, Math.min(MAX_PERIODS, parsed))
      : periods.length
    setCount(nextCount)
    setCountText(String(nextCount))
    if (nextCount !== periods.length) {
      setPeriods((current) =>
        resizePeriods(current, nextCount, {
          duration,
          gap: breakMinutes,
          uniform: mode === 'uniform',
        }),
      )
    }
    setError('')
  }

  const switchMode = (nextMode: Mode) => {
    if (nextMode === mode) return
    if (nextMode === 'uniform') {
      const nextDuration = Math.max(
        5,
        Math.min(180, periods[0] ? periodDuration(periods[0]) : 45),
      )
      setDuration(nextDuration)
      setPeriods((current) =>
        current.map((period) => ({
          ...period,
          end: addToStart(period.start, nextDuration) || period.end,
        })),
      )
    }
    setMode(nextMode)
    setError('')
  }

  const applyDuration = (value: number) => {
    const nextDuration = Math.max(5, Math.min(180, Math.floor(value) || 45))
    setDuration(nextDuration)
    setError('')
    setPeriods((current) =>
      current.map((period) => ({
        ...period,
        end: addToStart(period.start, nextDuration) || period.end,
      })),
    )
  }

  const updateStart = (index: number, value: string) => {
    setError('')
    setPeriods((current) =>
      current.map((period, currentIndex) => {
        if (currentIndex !== index) return period
        if (mode === 'uniform') {
          return {
            start: value,
            end: addToStart(value, duration) || period.end,
          }
        }
        return { ...period, start: value }
      }),
    )
  }

  const updateEnd = (index: number, value: string) => {
    setError('')
    setPeriods((current) =>
      current.map((period, currentIndex) =>
        currentIndex === index ? { ...period, end: value } : period,
      ),
    )
  }

  const generateUniform = () => {
    const first = periods[0]
    if (!first || !isValidTime(first.start)) {
      setError('先设置第 1 节的开始时间。')
      return
    }
    if (duration <= 0) {
      setError('每节时长需要大于 0 分钟。')
      return
    }

    const step = duration + Math.max(0, breakMinutes)
    const parsedCount = Number.parseInt(countText, 10)
    const targetCount = Number.isFinite(parsedCount)
      ? Math.max(1, Math.min(MAX_PERIODS, parsedCount))
      : count
    const next = Array.from({ length: targetCount }, (_, index) => {
      const startMinutes = minutesOf(first.start) + index * step
      return {
        start: toTime(startMinutes),
        end: toTime(startMinutes + duration),
      }
    })

    const last = next[next.length - 1]
    if (!last || minutesOf(last.end) <= minutesOf(last.start)) {
      setError('按这个间隔生成会超出一天，请调小第 1 节开始时间或节数。')
      return
    }

    setPeriods(next)
    setCount(targetCount)
    setCountText(String(targetCount))
    setError('')
  }

  const resetDefault = () => {
    const defaultPeriods = clonePeriods(DEFAULT_PERIODS)
    setPeriods(defaultPeriods)
    setCount(defaultPeriods.length)
    setCountText(String(defaultPeriods.length))
    setMode('uniform')
    setDuration(45)
    setBreakMinutes(10)
    setError('')
  }

  const handleSave = () => {
    const parsed = Number.parseInt(countText, 10)
    const nextCount = Number.isFinite(parsed)
      ? Math.max(1, Math.min(MAX_PERIODS, parsed))
      : periods.length
    const nextPeriods =
      nextCount === periods.length
        ? clonePeriods(periods)
        : resizePeriods(periods, nextCount, {
            duration,
            gap: breakMinutes,
            uniform: mode === 'uniform',
          })

    for (let index = 0; index < nextPeriods.length; index += 1) {
      const period = nextPeriods[index]
      if (!isValidTime(period.start) || !isValidTime(period.end)) {
        setError(`第 ${index + 1} 节的时间不完整。`)
        return
      }
      if (minutesOf(period.end) <= minutesOf(period.start)) {
        setError(`第 ${index + 1} 节的结束时间要晚于开始时间。`)
        return
      }
      if (index > 0 && minutesOf(period.start) < minutesOf(nextPeriods[index - 1].end)) {
        setError(`第 ${index + 1} 节与上一节的时间重叠了。`)
        return
      }
    }

    if (semesterStart && !isValidDateKey(semesterStart)) {
      setError('开学日期格式不正确。')
      return
    }

    setSettings((current) => ({
      ...current,
      periods: nextPeriods,
      semesterStart: semesterStart || '',
    }))

    const hidden = courses.filter((course) => !courseFitsPeriods(course, nextPeriods)).length
    toast(hidden > 0 ? `课表已更新，${hidden} 门超出节次的课程已隐藏` : '课表设置已保存')
    onClose()
  }

  const hiddenCount = (() => {
    const parsed = Number.parseInt(countText, 10)
    const draftCount = Number.isFinite(parsed)
      ? Math.max(1, Math.min(MAX_PERIODS, parsed))
      : periods.length
    return courses.filter(
      (course) =>
        course.start < 1 ||
        course.end < course.start ||
        course.start > draftCount ||
        course.end > draftCount,
    ).length
  })()
  const teachingWeek = teachingWeekFor(new Date(), semesterStart)
  const weekHint = !isValidDateKey(semesterStart)
    ? '留空则不按周过滤；也可以点「用本周一」。'
    : teachingWeek !== null && teachingWeek >= 1
      ? `按这个日期，今天是第 ${teachingWeek} 教学周。`
      : '按这个日期，今天还没开学。'

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      footerSpread
      title="课表设置"
      subtitle="调整开学日期、每天节数和每节课的时间。"
      footer={
        <>
          <span className="field-hint">{periodsSummary(periods)}</span>
          <div className="urp-footer-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              保存设置
            </button>
          </div>
        </>
      }
    >
      <div className="schedule-settings">
        <section className="schedule-block">
          <div className="schedule-block-head">
            <span className="schedule-block-title">开学日期</span>
            <span className="schedule-block-desc">用于计算当前教学周</span>
          </div>
          <div className="schedule-inline">
            <input
              type="date"
              className="input schedule-date"
              value={semesterStart}
              onChange={(event) => {
                setSemesterStart(event.target.value)
                setError('')
              }}
              aria-label="开学日期"
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setSemesterStart(semesterStartDefault())
                setError('')
              }}
            >
              用本周一
            </button>
          </div>
          <span className="field-hint">{weekHint}</span>
        </section>

        <section className="schedule-block">
          <div className="schedule-block-head">
            <span className="schedule-block-title">节数</span>
            <span className="schedule-block-desc">每天最多 {MAX_PERIODS} 节</span>
          </div>
          <div className="schedule-inline">
            <input
              type="number"
              min={1}
              max={MAX_PERIODS}
              className="input schedule-count"
              value={countText}
              onChange={(event) => {
                setCountText(event.target.value)
                setError('')
              }}
              onBlur={commitCount}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  commitCount()
                }
              }}
              aria-label="每天节数"
            />
            <span className="field-hint">节 / 天</span>
          </div>
          {hiddenCount > 0 ? (
            <p className="schedule-warning">
              有 {hiddenCount} 门课程的节次超出当前设置，保存后会隐藏（数据保留）。
            </p>
          ) : null}
        </section>

        <section className="schedule-block">
          <div className="schedule-block-head">
            <span className="schedule-block-title">作息</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetDefault}>
              恢复默认
            </button>
          </div>

          <div className="segmented">
            <button
              type="button"
              data-active={mode === 'uniform'}
              aria-pressed={mode === 'uniform'}
              onClick={() => switchMode('uniform')}
            >
              每节时长一致
            </button>
            <button
              type="button"
              data-active={mode === 'custom'}
              aria-pressed={mode === 'custom'}
              onClick={() => switchMode('custom')}
            >
              逐节自定义
            </button>
          </div>

          {mode === 'uniform' ? (
            <div className="schedule-fields">
              <div className="field">
                <label className="field-label" htmlFor="schedule-duration">
                  每节时长（分钟）
                </label>
                <input
                  id="schedule-duration"
                  type="number"
                  min={5}
                  max={180}
                  step={5}
                  className="input"
                  value={duration}
                  onChange={(event) => applyDuration(Number(event.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="schedule-break">
                  课间休息（分钟）
                </label>
                <input
                  id="schedule-break"
                  type="number"
                  min={0}
                  max={120}
                  step={5}
                  className="input"
                  value={breakMinutes}
                  onChange={(event) => {
                    setBreakMinutes(
                      Math.max(0, Math.min(120, Number(event.target.value) || 0)),
                    )
                    setError('')
                  }}
                />
              </div>
              <div className="field schedule-generate">
                <span className="field-label">按间隔铺满</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={generateUniform}>
                  <RefreshCw size={13} strokeWidth={1.8} />
                  用第 1 节生成
                </button>
              </div>
            </div>
          ) : null}

          <div className="period-list">
            <div className="period-list-head">
              <span>节次</span>
              <span>开始</span>
              <span />
              <span>结束</span>
            </div>
            {periods.map((period, index) => (
              <div className="period-row" key={index}>
                <span className="period-no">{index + 1}</span>
                <input
                  type="time"
                  className="input period-time"
                  value={period.start}
                  onChange={(event) => updateStart(index, event.target.value)}
                  aria-label={`第 ${index + 1} 节开始时间`}
                />
                <span className="period-dash">–</span>
                {mode === 'uniform' ? (
                  <span className="period-end">{period.end || '—'}</span>
                ) : (
                  <input
                    type="time"
                    className="input period-time"
                    value={period.end}
                    onChange={(event) => updateEnd(index, event.target.value)}
                    aria-label={`第 ${index + 1} 节结束时间`}
                  />
                )}
              </div>
            ))}
          </div>

          {mode === 'uniform' ? (
            <span className="field-hint">结束时间按每节时长自动计算，修改开始时间会同步更新。</span>
          ) : (
            <span className="field-hint">逐节填写开始和结束时间；相邻节次不能重叠。</span>
          )}

          {error ? <p className="form-error">{error}</p> : null}
        </section>
      </div>
    </Modal>
  )
}
