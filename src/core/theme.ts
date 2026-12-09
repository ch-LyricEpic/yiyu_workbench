import { useEffect, useState } from 'react'
import { defaultSettings } from '../data/seed'
import { STORE_KEYS, useStoredState } from './storage'
import type { Settings, ThemeMode } from './types'

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function useResolvedTheme() {
  const [settings, setSettings] = useStoredState<Settings>(STORE_KEYS.settings, defaultSettings)
  const [systemDark, setSystemDark] = useState(systemPrefersDark)

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [])

  const resolved = settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    document.documentElement.style.colorScheme = resolved
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.content = resolved === 'dark' ? '#151517' : '#ffffff'
  }, [resolved])

  return {
    mode: settings.theme,
    resolved,
    setMode: (mode: ThemeMode) => setSettings((current) => ({ ...current, theme: mode })),
  }
}
