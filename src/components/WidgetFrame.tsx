import type { CSSProperties, ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { WidgetDefinition } from '../core/types'

interface WidgetFrameProps {
  widget: WidgetDefinition
  count?: number
  span?: number
  onOpen?: () => void
  children: ReactNode
}

export function WidgetFrame({ widget, count, span, onOpen, children }: WidgetFrameProps) {
  const Icon = widget.icon
  const widgetSpan = span ?? widget.defaultSpan
  return (
    <section
      className="widget"
      data-span={widgetSpan}
      style={{ '--widget-span': widgetSpan } as CSSProperties}
      aria-label={widget.title}
    >
      <header className="widget-header">
        <div className="widget-heading">
          <Icon size={14} strokeWidth={1.8} />
          <span>{widget.title}</span>
          {typeof count === 'number' ? <span className="widget-heading-count">{count}</span> : null}
        </div>
        {onOpen ? (
          <div className="widget-actions">
            <button className="widget-link" type="button" onClick={onOpen}>
              查看全部
              <ArrowUpRight size={12} strokeWidth={1.8} />
            </button>
          </div>
        ) : null}
      </header>
      <div className="widget-body">{children}</div>
    </section>
  )
}
