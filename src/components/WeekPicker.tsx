import { MAX_WEEKS, formatWeeks, parityWeeks, weeksInRange } from '../core/weeks'

interface WeekPickerProps {
  everyWeek: boolean
  weeks: number[]
  onEveryWeekChange: (everyWeek: boolean) => void
  onWeeksChange: (weeks: number[]) => void
}

const WEEK_NUMBERS = Array.from({ length: MAX_WEEKS }, (_, index) => index + 1)
const PRESETS = [16, 18, 20]
const DEFAULT_END = 16

export function WeekPicker({
  everyWeek,
  weeks,
  onEveryWeekChange,
  onWeeksChange,
}: WeekPickerProps) {
  const selected = new Set(weeks)
  const summary = everyWeek ? '每周' : weeks.length === 0 ? '未选择' : formatWeeks(weeks)

  const toggleWeek = (week: number) => {
    const next = new Set(selected)
    if (next.has(week)) next.delete(week)
    else next.add(week)
    onWeeksChange(Array.from(next).sort((a, b) => a - b))
  }

  const applyParity = (parity: 'odd' | 'even') => {
    onWeeksChange(parityWeeks(weeks, parity, DEFAULT_END))
  }

  return (
    <div className="week-picker">
      <div className="week-picker-head">
        <div className="segmented">
          <button
            type="button"
            data-active={everyWeek}
            aria-pressed={everyWeek}
            onClick={() => onEveryWeekChange(true)}
          >
            每周
          </button>
          <button
            type="button"
            data-active={!everyWeek}
            aria-pressed={!everyWeek}
            onClick={() => {
              onEveryWeekChange(false)
              if (weeks.length === 0) onWeeksChange(weeksInRange(1, DEFAULT_END))
            }}
          >
            按周选择
          </button>
        </div>
        <span className="week-summary" data-empty={!everyWeek && weeks.length === 0}>
          {summary}
        </span>
      </div>

      {everyWeek ? (
        <span className="field-hint">
          这门课每周都上；切换为「按周选择」可以设置单双周或指定周次。
        </span>
      ) : (
        <>
          <div className="week-picker-actions" role="group" aria-label="快速选择周次">
            <button type="button" className="week-preset" onClick={() => applyParity('odd')}>
              单周
            </button>
            <button type="button" className="week-preset" onClick={() => applyParity('even')}>
              双周
            </button>
            {PRESETS.map((end) => (
              <button
                type="button"
                className="week-preset"
                key={end}
                onClick={() => onWeeksChange(weeksInRange(1, end))}
              >
                1-{end}周
              </button>
            ))}
            <button type="button" className="week-preset" onClick={() => onWeeksChange([])}>
              清空
            </button>
          </div>

          <div className="week-grid" role="group" aria-label="选择上课周次">
            {WEEK_NUMBERS.map((week) => {
              const active = selected.has(week)
              return (
                <button
                  type="button"
                  className="week-chip"
                  key={week}
                  data-active={active}
                  aria-pressed={active}
                  onClick={() => toggleWeek(week)}
                >
                  {week}
                </button>
              )
            })}
          </div>

          <span className="field-hint">
            {weeks.length === 0
              ? '还没有选择周次；至少选择一周，或切换回「每周」。'
              : '点击数字切换周次；「每周」表示不限制周次。'}
          </span>
        </>
      )}
    </div>
  )
}
