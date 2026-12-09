import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { isWallpaperUrl } from '../core/image'
import { wallpaperTransform } from '../core/wallpaper'
import type { BackgroundScope } from '../core/types'
import { Modal } from './Modal'

interface WallpaperPositionDialogProps {
  open: boolean
  image: string
  initialX: number
  initialY: number
  initialScale: number
  scope: BackgroundScope
  onCancel: () => void
  onConfirm: (position: { x: number; y: number }, scale: number) => void
}

export function WallpaperPositionDialog({
  open,
  image,
  initialX,
  initialY,
  initialScale,
  scope,
  onCancel,
  onConfirm,
}: WallpaperPositionDialogProps) {
  const [position, setPosition] = useState({ x: initialX, y: initialY })
  const [scale, setScale] = useState(initialScale)
  const [dragging, setDragging] = useState(false)
  const [imageError, setImageError] = useState(false)
  const frameRef = useRef<HTMLDivElement>(null)
  const positionRef = useRef(position)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    x: number
    y: number
  } | null>(null)
  const source = isWallpaperUrl(image) ? image.trim() : ''

  useEffect(() => {
    if (!open) return
    const next = { x: initialX, y: initialY }
    positionRef.current = next
    setPosition(next)
    setScale(Math.max(100, Math.min(200, initialScale)))
    setDragging(false)
    setImageError(false)
    dragRef.current = null
  }, [open, initialX, initialY, initialScale])

  useEffect(() => {
    setImageError(false)
  }, [image])

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!frameRef.current) return
    event.preventDefault()
    try {
      frameRef.current.setPointerCapture(event.pointerId)
    } catch {
      // 不支持 pointer capture 时仍允许在元素内拖动。
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: positionRef.current.x,
      y: positionRef.current.y,
    }
    setDragging(true)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    const element = frameRef.current
    if (!drag || !element || drag.pointerId !== event.pointerId) return

    const rect = element.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const next = {
      // 抓住图片拖动：图片跟手向右/下移动，对应 object-position 百分比减小。
      x: Math.max(0, Math.min(100, drag.x - ((event.clientX - drag.startX) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, drag.y - ((event.clientY - drag.startY) / rect.height) * 100)),
    }
    positionRef.current = next
    setPosition(next)
  }

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragging(false)
    try {
      frameRef.current?.releasePointerCapture(event.pointerId)
    } catch {
      // 指针已经释放时忽略。
    }
  }

  const resetPosition = () => {
    const centered = { x: 50, y: 50 }
    positionRef.current = centered
    setPosition(centered)
  }

  return (
    <Modal
      open={open}
      onClose={onCancel}
      size="lg"
      footerSpread
      title="调整背景位置与缩放"
      subtitle="拖动背景图片调整位置，用缩放滑块改变显示范围；确认后位置和比例就固定下来。"
      footer={
        <>
          <span className="field-hint">
            位置 {Math.round(position.x)}% / {Math.round(position.y)}% · 缩放 {Math.round(scale)}%
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={onCancel}>
              取消
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onConfirm({ ...positionRef.current }, scale)}
              disabled={!source || imageError}
            >
              使用这张图片
            </button>
          </div>
        </>
      }
    >
      <div className="wallpaper-position">
        <div
          className="wallpaper-position-frame"
          ref={frameRef}
          data-dragging={dragging}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {source && !imageError ? (
            <img
              className="wallpaper-position-image"
              src={source}
              alt=""
              draggable={false}
              onError={() => setImageError(true)}
              onLoad={() => setImageError(false)}
              style={{ transform: wallpaperTransform(position.x, position.y, scale / 100) }}
            />
          ) : null}

          {!source || imageError ? (
            <div className="wallpaper-position-error">图片无法预览，请检查链接或重新选择</div>
          ) : null}

          <div className="wallpaper-position-ui" data-scope={scope} aria-hidden="true">
            <div className="wp-mock-topbar" />
            <div className="wp-mock-body">
              <div className="wp-mock-sidebar" />
            </div>
          </div>
        </div>

        <div className="wallpaper-position-actions">
          <div className="wallpaper-position-zoom">
            <span>缩放</span>
            <input
              type="range"
              min={100}
              max={200}
              step={1}
              value={scale}
              onChange={(event) => setScale(Number(event.target.value))}
              disabled={!source || imageError}
              aria-label="背景缩放比例"
            />
            <strong>{Math.round(scale)}%</strong>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetPosition}>
            <RotateCcw size={13} strokeWidth={1.8} />
            居中
          </button>
        </div>
      </div>
    </Modal>
  )
}
