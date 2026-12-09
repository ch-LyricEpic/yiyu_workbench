import type { DragEvent } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { openAppLink } from '../core/desktop'
import { safeHostname } from '../core/utils'
import type { AppLink } from '../core/types'
import { AppIcon } from './AppIcon'

interface AppTileProps {
  app: AppLink
  compact?: boolean
  draggable?: boolean
  dragging?: boolean
  dragOver?: boolean
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void
  onDragEnd?: () => void
  onDragOver?: (event: DragEvent<HTMLButtonElement>) => void
  onDragLeave?: (event: DragEvent<HTMLButtonElement>) => void
  onDrop?: (event: DragEvent<HTMLButtonElement>) => void
}

export function AppTile({
  app,
  compact = false,
  draggable = false,
  dragging = false,
  dragOver = false,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}: AppTileProps) {
  const host = app.kind === 'web' ? safeHostname(app.target) : '本地应用'
  return (
    <button
      type="button"
      className={compact ? 'app-card app-card-compact' : 'app-card'}
      onClick={() => void openAppLink(app)}
      title={`打开 ${app.name}${host ? ` · ${host}` : ''}`}
      aria-label={compact ? `打开 ${app.name}` : undefined}
      draggable={draggable || undefined}
      data-app-id={app.id}
      data-dragging={dragging}
      data-drag-over={dragOver}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {compact ? (
        <AppIcon icon={app.icon} image={app.iconImage} tone={app.tone} size={44} />
      ) : (
        <>
          <AppIcon icon={app.icon} image={app.iconImage} tone={app.tone} />
          <span className="app-card-copy">
            <span className="app-card-name">{app.name}</span>
            <span className="app-card-desc">{app.description || host}</span>
          </span>
          <ArrowUpRight className="app-card-arrow" size={14} strokeWidth={1.7} />
        </>
      )}
    </button>
  )
}
