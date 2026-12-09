import { CalendarDays, Pencil } from 'lucide-react'
import { countdownDays, formatCountdownDate } from '../core/countdowns'
import type { Countdown } from '../core/types'

interface CountdownCardProps {
  countdown: Countdown
  now?: Date
  preview?: boolean
  onEdit?: () => void
}

export function CountdownCard({ countdown, now, preview = false, onEdit }: CountdownCardProps) {
  const days = countdownDays(countdown.date, now)
  const absoluteDays = Math.abs(days)
  const past = days < 0
  const spoken =
    days === 0 ? '就是今天' : days > 0 ? `还有 ${absoluteDays} 天` : `已经 ${absoluteDays} 天`

  return (
    <article
      className="countdown-card"
      data-tone={past ? 'amber' : 'blue'}
      data-past={past}
      data-today={days === 0}
      data-preview={preview}
      aria-label={`${countdown.title}，${formatCountdownDate(countdown.date)}，${spoken}`}
    >
      <div className="countdown-card-count" aria-hidden="true">
        <span className="countdown-card-number">{absoluteDays}</span>
      </div>

      <div className="countdown-card-copy">
        <div className="countdown-card-head">
          <h2>
            {countdown.title}
            {past ? <span className="countdown-past-mark">已经</span> : null}
          </h2>
          {onEdit ? (
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={onEdit}
              aria-label={`编辑 ${countdown.title}`}
            >
              <Pencil size={13} strokeWidth={1.8} />
            </button>
          ) : null}
        </div>
        <div className="countdown-card-date">
          <CalendarDays size={11} strokeWidth={1.8} />
          {formatCountdownDate(countdown.date)}
        </div>
        {countdown.note ? <p>{countdown.note}</p> : null}
      </div>
    </article>
  )
}
