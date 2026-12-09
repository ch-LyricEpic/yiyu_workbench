import { useCallback, useRef, useSyncExternalStore } from 'react'
import { createSeedData, defaultSettings } from '../data/seed'
import { isValidDateKey } from './date'
import { normalizePeriods } from './periods'
import { normalizeUiScale } from './ui'
import type {
  AppFolder,
  BackupFile,
  Countdown,
  Settings,
  ThemeMode,
  WorkspaceData,
} from './types'

export const STORE_KEYS = {
  settings: 'yiyu.settings.v1',
  apps: 'yiyu.apps.v1',
  courses: 'yiyu.courses.v1',
  todos: 'yiyu.todos.v1',
  videos: 'yiyu.videos.v1',
  countdowns: 'yiyu.countdowns.v1',
} as const

export type StoreKey = `yiyu.${string}`

const cache = new Map<string, unknown>()
const listeners = new Map<string, Set<() => void>>()
let storageListenerBound = false

function notify(key: string): void {
  listeners.get(key)?.forEach((listener) => listener())
}

function bindStorageListener(): void {
  if (storageListenerBound || typeof window === 'undefined') return
  storageListenerBound = true
  window.addEventListener('storage', (event) => {
    if (!event.key || !event.key.startsWith('yiyu.')) return
    cache.delete(event.key)
    notify(event.key)
  })
}

function normalizeNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback
}

function normalizeStored<T>(key: string, value: unknown, fallback: T): T {  if (key === STORE_KEYS.settings) {
    const source =
      typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
    const themes: ThemeMode[] = ['light', 'dark', 'system']
    const theme = themes.includes(source.theme as ThemeMode)
      ? (source.theme as ThemeMode)
      : defaultSettings.theme
    const normalized: Settings = {
      displayName:
        typeof source.displayName === 'string' ? source.displayName : defaultSettings.displayName,
      signature:
        typeof source.signature === 'string'
          ? source.signature.slice(0, 60)
          : defaultSettings.signature,
      workspaceName:
        typeof source.workspaceName === 'string'
          ? source.workspaceName
          : defaultSettings.workspaceName,
      uiScale: normalizeUiScale(source.uiScale),
      theme,
      widgetOrder: Array.isArray(source.widgetOrder)
        ? source.widgetOrder.filter((item): item is string => typeof item === 'string')
        : [...defaultSettings.widgetOrder],
      hiddenWidgets: Array.isArray(source.hiddenWidgets)
        ? source.hiddenWidgets.filter((item): item is string => typeof item === 'string')
        : [],
      widgetSpans: isRecord(source.widgetSpans)
        ? (Object.fromEntries(
            Object.entries(source.widgetSpans).filter(
              ([key, value]) =>
                typeof key === 'string' &&
                typeof value === 'number' &&
                [4, 6, 12].includes(value),
            ),
          ) as Record<string, number>)
        : {},
      showWeekends:
        typeof source.showWeekends === 'boolean'
          ? source.showWeekends
          : defaultSettings.showWeekends,
      backgroundImage:
        typeof source.backgroundImage === 'string' ? source.backgroundImage : '',
      backgroundOpacity:
        typeof source.backgroundOpacity === 'number' &&
        Number.isFinite(source.backgroundOpacity)
          ? Math.min(100, Math.max(0, source.backgroundOpacity))
          : defaultSettings.backgroundOpacity,
      backgroundScope: source.backgroundScope === 'content' ? 'content' : 'full',
      backgroundPositionX: normalizeNumber(source.backgroundPositionX, 50, 0, 100),
      backgroundPositionY: normalizeNumber(source.backgroundPositionY, 50, 0, 100),
      backgroundScale: normalizeNumber(source.backgroundScale, 100, 100, 200),
      backgroundBlur: normalizeNumber(source.backgroundBlur, 0, 0, 24),
      lanUploadDirectory:
        typeof source.lanUploadDirectory === 'string' ? source.lanUploadDirectory : '',
      semesterStart:
        typeof source.semesterStart === 'string' && isValidDateKey(source.semesterStart)
          ? source.semesterStart
          : defaultSettings.semesterStart,
      pinnedOrder: Array.isArray(source.pinnedOrder)
        ? source.pinnedOrder.filter((item): item is string => typeof item === 'string')
        : [],
      appDisplayMode: source.appDisplayMode === 'icons' ? 'icons' : 'detail',
      appFolders: Array.isArray(source.appFolders)
        ? source.appFolders
            .filter(isRecord)
            .map((item): AppFolder | null => {
              const id = typeof item.id === 'string' ? item.id.trim() : ''
              const name = typeof item.name === 'string' ? item.name.trim().slice(0, 40) : ''
              if (!id || !name) return null
              const appIds = Array.isArray(item.appIds)
                ? Array.from(
                    new Set(item.appIds.filter((value): value is string => typeof value === 'string')),
                  )
                : []
              if (appIds.length === 0) return null
              return { id, name, appIds }
            })
            .filter((item): item is AppFolder => item !== null)
        : [],
      periods: normalizePeriods(source.periods),
    }
    return normalized as T
  }
  if (key === STORE_KEYS.countdowns) {
    if (!Array.isArray(value)) return fallback
    const normalized = value
      .filter(isRecord)
      .map((item): Countdown | null => {
        const id = typeof item.id === 'string' ? item.id.trim() : ''
        const title = typeof item.title === 'string' ? item.title.trim().slice(0, 60) : ''
        const date = typeof item.date === 'string' ? item.date : ''
        if (!id || !title || !isValidDateKey(date)) return null
        return {
          id,
          title,
          date,
          note: typeof item.note === 'string' ? item.note.slice(0, 300) : '',
          createdAt:
            typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        }
      })
      .filter((item): item is Countdown => item !== null)
    return normalized as T
  }
  if (!Array.isArray(value)) return fallback
  return value as T
}

function readRaw<T>(key: string, fallback: T): T {
  bindStorageListener()
  if (cache.has(key)) return cache.get(key) as T
  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) {
      const parsed = JSON.parse(raw) as unknown
      const normalized = normalizeStored(key, parsed, fallback)
      cache.set(key, normalized)
      return normalized
    }
  } catch {
    // A broken record should never take the whole workspace down.
  }
  cache.set(key, fallback)
  return fallback
}

export function writeStore<T>(key: StoreKey, value: T): void {
  cache.set(key, value)
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode or a full quota: keep the in-memory value usable.
  }
  notify(key)
}

function subscribe(key: string, callback: () => void): () => void {
  let set = listeners.get(key)
  if (!set) {
    set = new Set()
    listeners.set(key, set)
  }
  set.add(callback)
  return () => {
    set?.delete(callback)
    if (set?.size === 0) listeners.delete(key)
  }
}

export function useStoredState<T>(key: StoreKey, fallback: T) {
  const fallbackRef = useRef(fallback)
  const subscribeRef = useCallback((callback: () => void) => subscribe(key, callback), [key])
  const getSnapshot = useCallback(
    () => readRaw<T>(key, fallbackRef.current),
    [key],
  )
  const value = useSyncExternalStore(subscribeRef, getSnapshot, getSnapshot)
  const setValue = useCallback(
    (next: T | ((previous: T) => T)) => {
      const previous = readRaw<T>(key, fallbackRef.current)
      const resolved =
        typeof next === 'function' ? (next as (previous: T) => T)(previous) : next
      writeStore(key, resolved)
    },
    [key],
  )
  return [value, setValue] as const
}

export function ensureSeeded(): void {
  const seed = createSeedData()
  const entries: Array<[StoreKey, unknown]> = [
    [STORE_KEYS.settings, seed.settings],
    [STORE_KEYS.apps, seed.apps],
    [STORE_KEYS.courses, seed.courses],
    [STORE_KEYS.todos, seed.todos],
    [STORE_KEYS.videos, seed.videos],
    [STORE_KEYS.countdowns, seed.countdowns],
  ]
  for (const [key, value] of entries) {
    try {
      const raw = localStorage.getItem(key)
      if (raw === null) {
        localStorage.setItem(key, JSON.stringify(value))
        continue
      }
      const parsed = JSON.parse(raw) as unknown
      const normalized = normalizeStored(key, parsed, value)
      if (JSON.stringify(normalized) !== JSON.stringify(parsed)) {
        localStorage.setItem(key, JSON.stringify(normalized))
        cache.set(key, normalized)
      }
    } catch {
      try {
        localStorage.setItem(key, JSON.stringify(value))
        cache.set(key, value)
      } catch {
        // The app still works in memory if storage is unavailable.
      }
    }
  }
}

export function readWorkspace(): WorkspaceData {
  const seed = createSeedData()
  return {
    settings: readRaw(STORE_KEYS.settings, seed.settings),
    apps: readRaw(STORE_KEYS.apps, seed.apps),
    courses: readRaw(STORE_KEYS.courses, seed.courses),
    todos: readRaw(STORE_KEYS.todos, seed.todos),
    videos: readRaw(STORE_KEYS.videos, seed.videos),
    countdowns: readRaw(STORE_KEYS.countdowns, seed.countdowns),
  }
}

function coreKeySet(): Set<string> {
  return new Set(Object.values(STORE_KEYS))
}

function collectExtensionRecords(): Record<string, unknown> {
  const core = coreKeySet()
  const records: Record<string, unknown> = {}
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (!key || !key.startsWith('yiyu.') || core.has(key)) continue
      const raw = localStorage.getItem(key)
      if (raw === null) continue
      try {
        records[key] = JSON.parse(raw) as unknown
      } catch {
        // Skip unreadable extension data instead of failing the whole backup.
      }
    }
  } catch {
    // Storage access can be denied in private mode; the core backup still exports.
  }
  return records
}

export function exportWorkspace(): BackupFile {
  const records = collectExtensionRecords()
  return {
    app: 'yiyu-workbench',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: readWorkspace(),
    ...(Object.keys(records).length > 0 ? { records } : {}),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function parseBackup(input: string): { ok: true; file: BackupFile } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(input)
  } catch {
    return { ok: false, error: '文件不是有效的 JSON。' }
  }
  if (!isRecord(parsed) || parsed.app !== 'yiyu-workbench' || !isRecord(parsed.data)) {
    return { ok: false, error: '这不是一隅工作台导出的备份文件。' }
  }
  const data = parsed.data
  if (
    !isRecord(data.settings) ||
    !Array.isArray(data.apps) ||
    !Array.isArray(data.courses) ||
    !Array.isArray(data.todos) ||
    !Array.isArray(data.videos)
  ) {
    return { ok: false, error: '备份内容不完整，缺少工作台数据。' }
  }
  const seed = createSeedData()
  const records: Record<string, unknown> = {}
  if (isRecord(parsed.records)) {
    const core = coreKeySet()
    for (const [key, value] of Object.entries(parsed.records)) {
      if (key.startsWith('yiyu.') && !core.has(key)) records[key] = value
    }
  }
  const file: BackupFile = {
    app: 'yiyu-workbench',
    version: 1,
    exportedAt:
      typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    data: {
      settings: { ...seed.settings, ...(data.settings as unknown as WorkspaceData['settings']) },
      apps: data.apps as WorkspaceData['apps'],
      courses: data.courses as WorkspaceData['courses'],
      todos: data.todos as WorkspaceData['todos'],
      videos: data.videos as WorkspaceData['videos'],
      countdowns: Array.isArray(data.countdowns)
        ? (data.countdowns as WorkspaceData['countdowns'])
        : [],
    },
    ...(Object.keys(records).length > 0 ? { records } : {}),
  }
  return { ok: true, file }
}

export function applyBackup(file: BackupFile): void {
  writeStore(
    STORE_KEYS.settings,
    normalizeStored(STORE_KEYS.settings, file.data.settings, defaultSettings),
  )
  writeStore(STORE_KEYS.apps, file.data.apps)
  writeStore(STORE_KEYS.courses, file.data.courses)
  writeStore(STORE_KEYS.todos, file.data.todos)
  writeStore(STORE_KEYS.videos, file.data.videos)
  writeStore(
    STORE_KEYS.countdowns,
    normalizeStored(STORE_KEYS.countdowns, file.data.countdowns, []),
  )
  if (file.records) {
    for (const [key, value] of Object.entries(file.records)) {
      if (key.startsWith('yiyu.') && !coreKeySet().has(key)) {
        writeStore(key as StoreKey, value)
      }
    }
  }
}

function removeExtensionRecords(): void {
  const core = coreKeySet()
  try {
    const keys: string[] = []
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (key && key.startsWith('yiyu.') && !core.has(key)) keys.push(key)
    }
    for (const key of keys) {
      localStorage.removeItem(key)
      cache.delete(key)
      notify(key)
    }
  } catch {
    // Nothing to clean up when storage is unavailable.
  }
}

export function resetToSample(): void {
  removeExtensionRecords()
  const seed = createSeedData()
  const currentSettings = readWorkspace().settings
  applyBackup({
    app: 'yiyu-workbench',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { ...seed, settings: currentSettings },
  })
}

export function clearWorkspace(): void {
  removeExtensionRecords()
  const seed = createSeedData()
  const currentSettings = readWorkspace().settings
  applyBackup({
    app: 'yiyu-workbench',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      ...seed,
      settings: currentSettings,
      apps: [],
      courses: [],
      todos: [],
      videos: [],
      countdowns: [],
    },
  })
}

export function downloadBackup(): void {
  const backup = exportWorkspace()
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  const date = new Date()
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(
    date.getDate(),
  ).padStart(2, '0')}`
  anchor.href = url
  anchor.download = `yiyu-backup-${stamp}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}
