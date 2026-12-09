import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { wallpaperCssValue } from '../core/image'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { useResolvedTheme } from '../core/theme'
import { ToastViewport } from '../core/toast'
import type { Settings } from '../core/types'
import { defaultSettings } from '../data/seed'
import { CommandPalette } from './CommandPalette'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { Wallpaper } from './Wallpaper'

export function AppShell() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [settings] = useStoredState<Settings>(STORE_KEYS.settings, defaultSettings)
  const scrollRef = useRef<HTMLElement>(null)
  const hasWallpaper = Boolean(wallpaperCssValue(settings.backgroundImage))
  const uiScale = Math.min(1.5, Math.max(0.9, settings.uiScale / 100))
  useResolvedTheme()

  useEffect(() => {
    const root = document.documentElement
    const desktop = window.yiyuDesktop
    if (desktop?.setZoom) {
      root.style.removeProperty('--ui-scale')
      void desktop
        .setZoom(uiScale)
        .then((result) => {
          if (!result.ok) root.style.setProperty('--ui-scale', String(uiScale))
        })
        .catch(() => {
          root.style.setProperty('--ui-scale', String(uiScale))
        })
      return
    }
    root.style.setProperty('--ui-scale', String(uiScale))
    return () => {
      root.style.removeProperty('--ui-scale')
    }
  }, [uiScale])

  useEffect(() => {
    if (hasWallpaper) {
      document.documentElement.dataset.wallpaper = 'true'
    } else {
      delete document.documentElement.dataset.wallpaper
    }
    return () => {
      delete document.documentElement.dataset.wallpaper
    }
  }, [hasWallpaper])

  useEffect(() => {
    setMenuOpen(false)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [pathname, search])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((current) => !current)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  return (
    <div className="app-shell" data-menu-open={menuOpen}>
      <Wallpaper
        image={settings.backgroundImage}
        opacity={settings.backgroundOpacity}
        positionX={settings.backgroundPositionX}
        positionY={settings.backgroundPositionY}
        scale={settings.backgroundScale}
        blur={settings.backgroundBlur}
        scope={settings.backgroundScope}
      />
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <Sidebar />
      <button
        type="button"
        className="sidebar-scrim"
        aria-label="关闭导航"
        onClick={() => setMenuOpen(false)}
      />
      <div className="workspace">
        <Topbar onOpenSearch={() => setPaletteOpen(true)} onOpenMenu={() => setMenuOpen(true)} />
        <main className="page-scroll" id="main-content" ref={scrollRef}>
          <Outlet />
        </main>
      </div>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        navigate={(to) => navigate(to)}
      />
      <ToastViewport />
    </div>
  )
}
