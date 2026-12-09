import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Clapperboard,
  Grid2X2,
  LayoutDashboard,
  ListTodo,
  Moon,
  Plus,
  Search,
  Settings2,
  Sun,
  Wifi,
} from 'lucide-react'
import { openAppLink } from '../core/desktop'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { useResolvedTheme } from '../core/theme'
import type { AppLink } from '../core/types'
import { createSeedData } from '../data/seed'
import { AppIcon } from './AppIcon'

interface PaletteItem {
  id: string
  label: string
  hint?: string
  group: '页面' | '操作' | '应用'
  icon: React.ReactNode
  keywords: string
  run: () => void
}

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  navigate: (to: string) => void
}

export function CommandPalette({ open, onClose, navigate }: CommandPaletteProps) {
  const [apps] = useStoredState<AppLink[]>(STORE_KEYS.apps, createSeedData().apps)
  const { resolved, setMode } = useResolvedTheme()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const items = useMemo<PaletteItem[]>(() => {
    const pages = [
      { to: '/', label: '总览', icon: <LayoutDashboard size={15} />, keywords: 'home dashboard 首页' },
      { to: '/apps', label: '应用库', icon: <Grid2X2 size={15} />, keywords: 'apps 网址 软件' },
      { to: '/timetable', label: '课程表', icon: <CalendarDays size={15} />, keywords: 'course 课表' },
      { to: '/countdowns', label: '倒数日', icon: <CalendarClock size={15} />, keywords: 'countdown days matter 纪念日 倒数' },
      { to: '/todos', label: '待办事项', icon: <ListTodo size={15} />, keywords: 'todo task 任务' },
      { to: '/watch', label: '稍后看', icon: <Clapperboard size={15} />, keywords: 'video 视频 收藏' },
      { to: '/transfer', label: '局域网传输', icon: <Wifi size={15} />, keywords: 'lan wifi upload 文件 传输 二维码' },
      { to: '/settings', label: '设置', icon: <Settings2 size={15} />, keywords: 'settings 偏好' },
    ]
    const pageItems: PaletteItem[] = pages.map((page) => ({
      id: `page-${page.to}`,
      label: page.label,
      group: '页面',
      icon: page.icon,
      keywords: page.keywords,
      run: () => {
        navigate(page.to)
        onClose()
      },
    }))

    const actions: PaletteItem[] = [
      {
        id: 'action-app',
        label: '添加应用',
        hint: '应用库',
        group: '操作',
        icon: <Plus size={15} />,
        keywords: 'add app 添加 网址',
        run: () => {
          navigate('/apps?new=1')
          onClose()
        },
      },
      {
        id: 'action-countdown',
        label: '添加倒数日',
        hint: '倒数日',
        group: '操作',
        icon: <Plus size={15} />,
        keywords: 'add countdown days 添加 倒数 纪念日',
        run: () => {
          navigate('/countdowns/new')
          onClose()
        },
      },
      {
        id: 'action-todo',
        label: '添加待办',
        hint: '待办事项',
        group: '操作',
        icon: <Plus size={15} />,
        keywords: 'add todo task 添加 任务',
        run: () => {
          navigate('/todos?new=1')
          onClose()
        },
      },
      {
        id: 'action-video',
        label: '添加稍后看',
        hint: '视频列表',
        group: '操作',
        icon: <Plus size={15} />,
        keywords: 'add video 添加 视频',
        run: () => {
          navigate('/watch?new=1')
          onClose()
        },
      },
      {
        id: 'action-course',
        label: '添加课程',
        hint: '课程表',
        group: '操作',
        icon: <Plus size={15} />,
        keywords: 'add course 添加 课程',
        run: () => {
          navigate('/timetable?new=1')
          onClose()
        },
      },
      {
        id: 'action-theme',
        label: resolved === 'dark' ? '切换到浅色模式' : '切换到深色模式',
        group: '操作',
        icon: resolved === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
        keywords: 'theme dark light 主题 深色 浅色',
        run: () => {
          setMode(resolved === 'dark' ? 'light' : 'dark')
          onClose()
        },
      },
    ]

    const appItems: PaletteItem[] = apps.map((app) => ({
      id: `app-${app.id}`,
      label: app.name,
      hint: app.category,
      group: '应用',
      icon: <AppIcon icon={app.icon} image={app.iconImage} tone={app.tone} size={22} />,
      keywords: `${app.name} ${app.description} ${app.category}`.toLowerCase(),
      run: () => {
        void openAppLink(app)
        onClose()
      },
    }))

    return [...pageItems, ...actions, ...appItems]
  }, [apps, navigate, onClose, resolved, setMode])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return items
    return items.filter((item) => `${item.label} ${item.keywords}`.toLowerCase().includes(term))
  }, [items, query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setSelected(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    setSelected(0)
  }, [query])

  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        setSelected((current) => Math.min(current + 1, Math.max(filtered.length - 1, 0)))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setSelected((current) => Math.max(current - 1, 0))
      } else if (event.key === 'Enter') {
        event.preventDefault()
        filtered[selected]?.run()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, filtered, selected, onClose])

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(
      `[data-palette-index="${selected}"]`,
    )
    node?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  if (!open) return null

  let lastGroup = ''

  return createPortal(
    <div
      className="cmd-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="cmd-panel" role="dialog" aria-modal="true" aria-label="搜索和命令">
        <div className="cmd-search">
          <Search size={17} strokeWidth={1.8} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索应用、页面或操作…"
            aria-label="搜索应用、页面或操作"
          />
          <span className="kbd">ESC</span>
        </div>
        <div className="cmd-list" ref={listRef}>
          {filtered.length === 0 ? (
            <div className="empty-state" style={{ minHeight: 150 }}>
              <div className="empty-state-title">没有找到</div>
              <div className="empty-state-desc">试试应用名、网址分类，或「添加」。</div>
            </div>
          ) : (
            filtered.map((item, index) => {
              const showGroup = item.group !== lastGroup
              lastGroup = item.group
              return (
                <div key={item.id}>
                  {showGroup ? <div className="cmd-group-label">{item.group}</div> : null}
                  <button
                    type="button"
                    className="cmd-item"
                    data-selected={index === selected}
                    data-palette-index={index}
                    onMouseEnter={() => setSelected(index)}
                    onClick={item.run}
                  >
                    {item.icon}
                    <span className="cmd-item-title">{item.label}</span>
                    {item.hint ? <span className="cmd-item-hint">{item.hint}</span> : null}
                    {index === selected ? <ArrowRight size={13} strokeWidth={1.8} /> : null}
                  </button>
                </div>
              )
            })
          )}
        </div>
        <div className="cmd-footer">
          <span>
            <span className="kbd">↑</span>
            <span className="kbd">↓</span>
            选择
          </span>
          <span>
            <span className="kbd">↵</span>
            打开
          </span>
          <span style={{ marginLeft: 'auto' }}>一隅 · 快速跳转</span>
        </div>
      </div>
    </div>,
    document.body,
  )
}
