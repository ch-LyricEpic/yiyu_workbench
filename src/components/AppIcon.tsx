import { useEffect, useState, type CSSProperties } from 'react'
import type { Tone } from '../core/types'
import { isEmoji } from '../core/utils'

export const TONE_HEX: Record<Tone, string> = {
  blue: '#4176e6',
  violet: '#7c5ce6',
  teal: '#0f9f8f',
  amber: '#d98b1f',
  rose: '#e5487a',
  green: '#2f9e5f',
  neutral: '#6b7280',
}

interface AppIconProps {
  icon: string
  image?: string
  tone: Tone
  size?: number
  className?: string
}

export function AppIcon({ icon, image, tone, size, className = '' }: AppIconProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const style: CSSProperties = {
    '--app-tone': TONE_HEX[tone],
    ...(size ? { width: size, height: size, borderRadius: Math.max(9, Math.round(size * 0.27)) } : {}),
  } as CSSProperties

  useEffect(() => {
    setImageFailed(false)
  }, [image])

  const showImage = Boolean(image) && !imageFailed

  return (
    <span
      className={`app-icon ${className}`.trim()}
      data-emoji={!showImage && isEmoji(icon)}
      data-image={showImage}
      style={style}
      aria-hidden="true"
    >
      {showImage && image ? (
        <img
          src={image}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
        />
      ) : (
        icon
      )}
    </span>
  )
}
