import { ArrowRight, CalendarClock, Plus } from 'lucide-react'
import { countdownDays, formatCountdownDate, sortCountdowns } from '../../core/countdowns'
import { STORE_KEYS, useStoredState } from '../../core/storage'
import { useNow } from '../../core/useNow'
import type { Countdown, WidgetDefinition, WidgetProps } from '../../core/types'
import { createSeedData } from '../../data/seed'

function CountdownWidget({ onNavigate }: WidgetProps) {
  const [countdowns] = useStoredState<Countdown[]>(
    STORE_KEYS.countdowns,
    createSeedData().countdowns,
  )
  const now = useNow(60_000)
  const sorted = sortCountdowns(countdowns, now)
  const upcomingCount = countdowns.filter((item) => countdownDays(item.date, now) >= 0).length

  return (
    <>
      <div className="widget-meta-row">
        <span>{countdowns.length} 个日子</span>
        <span>{upcomingCount} 个还没到</span>
      </div>

      {countdowns.length === 0 ? (
        <div className="widget-empty">
          <CalendarClock size={22} strokeWidth={1.6} />
          <div>
            <div style={{ color: 'var(--label-secondary)', fontWeight: 500 }}>还没有倒数日</div>
            <div style={{ marginTop: 4 }}>记下一个值得等待的日子。</div>
          </div>
        </div>
      ) : (
        <div className="countdown-widget-list">
          {sorted.slice(0, 4).map((countdown) => {
            const days = countdownDays(countdown.date, now)
            const absoluteDays = Math.abs(days)
            const past = days < 0

            return (
              <button
                type="button"
                className="countdown-widget-card"
                data-tone={past ? 'amber' : 'blue'}
                data-past={past}
                data-today={days === 0}
                key={countdown.id}
                onClick={() => onNavigate(`/countdowns/${countdown.id}/edit`)}
                aria-label={`${countdown.title}，${formatCountdownDate(countdown.date)}，${
                  past ? `已经 ${absoluteDays} 天` : `还有 ${absoluteDays} 天`
                }`}
              >
                <span className="countdown-widget-count" aria-hidden="true">
                  <strong>{absoluteDays}</strong>
                </span>
                <span className="countdown-widget-copy">
                  <span className="countdown-widget-title">
                    <span className="countdown-widget-title-text">{countdown.title}</span>
                    {past ? <span className="countdown-past-mark">已经</span> : null}
                  </span>
                  <span className="countdown-widget-date">
                    {formatCountdownDate(countdown.date)}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div className="widget-footer-row">
        <button
          type="button"
          className="widget-quiet-button"
          onClick={() => onNavigate('/countdowns/new')}
        >
          <Plus size={12} strokeWidth={1.8} />
          添加倒数日
        </button>
        <button
          type="button"
          className="widget-quiet-button"
          onClick={() => onNavigate('/countdowns')}
        >
          全部倒数日
          <ArrowRight size={12} strokeWidth={1.8} />
        </button>
      </div>
    </>
  )
}

export const definition: WidgetDefinition = {
  id: 'countdowns',
  title: '倒数日',
  description: '把期待的日子放在首页',
  icon: CalendarClock,
  defaultSpan: 12,
  minSpan: 12,
  maxSpan: 12,
  component: CountdownWidget,
}
