import { wallpaperCssValue } from '../core/image'
import { wallpaperTransform } from '../core/wallpaper'
import type { BackgroundScope } from '../core/types'

interface WallpaperProps {
  image: string
  opacity: number
  positionX?: number
  positionY?: number
  scale?: number
  blur?: number
  scope?: BackgroundScope
}

export function Wallpaper({
  image,
  opacity,
  positionX = 50,
  positionY = 50,
  scale = 100,
  blur = 0,
  scope = 'full',
}: WallpaperProps) {
  const background = wallpaperCssValue(image)
  if (!background) return null

  const safeBlur = Math.max(0, Math.min(24, Number.isFinite(blur) ? blur : 0))
  const safeScale = Math.max(100, Math.min(200, Number.isFinite(scale) ? scale : 100))
  const opacityValue = Math.max(0, Math.min(100, opacity)) / 100

  return (
    <div className="app-wallpaper" data-scope={scope} aria-hidden="true">
      <div
        className="app-wallpaper-image"
        style={{
          backgroundImage: background,
          backgroundPosition: 'center',
          opacity: opacityValue,
          filter: safeBlur > 0 ? `blur(${safeBlur}px)` : undefined,
          transform: wallpaperTransform(
            positionX,
            positionY,
            (safeScale / 100) * (safeBlur > 0 ? 1.04 : 1),
          ),
        }}
      />
    </div>
  )
}
