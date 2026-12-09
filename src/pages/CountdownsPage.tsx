import { useMemo } from 'react'
import { CalendarClock, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { CountdownCard } from '../components/CountdownCard'
import { PageHeader } from '../components/PageHeader'
import { countdownDays, sortCountdowns } from '../core/countdowns'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { useNow } from '../core/useNow'
import type { Countdown } from '../core/types'
import { createSeedData } from '../data/seed'

export function CountdownsPage() {
  const navigate = useNavigate()
  const [countdowns] = useStoredState<Countdown[]>(
    STORE_KEYS.countdowns,
    createSeedData().countdowns,
  )
  const now = useNow(60_000)
  const sorted = useMemo(() => sortCountdowns(countdowns, now), [countdowns, now])
  const next = sorted.find((item) => countdownDays(item.date, now) >= 0)

  return (
    <div className="page">
      <PageHeader
        eyebrow="Countdowns"
        title="倒数日"
        subtitle="把重要的日子放在前面，剩下的交给时间。"
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/countdowns/new')}
          >
            <Plus size={14} strokeWidth={2} />
            添加倒数日
          </button>
        }
      />

      {countdowns.length === 0 ? (
        <div className="card countdown-empty">
          <div className="empty-state">
            <div className="empty-state-icon">
              <CalendarClock size={18} strokeWidth={1.7} />
            </div>
            <div className="empty-state-title">还没有倒数日</div>
            <div className="empty-state-desc">记下一个期待的日子，让时间变得具体。</div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('/countdowns/new')}
            >
              <Plus size={13} strokeWidth={2} />
              添加第一个倒数日
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="countdown-summary">
            <span>
              <strong>{countdowns.length}</strong> 个日子
            </span>
            <span className="countdown-summary-sep" />
            {next ? (
              <span>
                最近的 <strong>{next.title}</strong>
              </span>
            ) : (
              <span>所有日子都已成为回忆。</span>
            )}
          </div>
          <div className="countdown-grid">
            {sorted.map((countdown) => (
              <CountdownCard
                key={countdown.id}
                countdown={countdown}
                now={now}
                onEdit={() => navigate(`/countdowns/${countdown.id}/edit`)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
