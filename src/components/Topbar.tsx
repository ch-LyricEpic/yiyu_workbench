import { useEffect, useRef, useState } from 'react'
import {
  CalendarPlus,
  Clapperboard,
  ListTodo,
  Menu,
  Plus,
  Search,
  SquarePlus,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { formatTodayLong } from '../core/date'

const PAGE_TITLES: Record<string, string> = {
  '/': '总览',
  '/apps': '应用库',
  '/timetable': '课程表',
  '/todos': '待办事项',
  '/watch': '稍后看',
  '/settings': '设置',
}

interface TopbarProps {
  onOpenSearch: () => void
  onOpenMenu: () => void
}

export function Topbar({ onOpenSearch, onOpenMenu }: TopbarProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [quickOpen, setQuickOpen] = useState(false)
  const quickRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!quickOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (!quickRef.current?.contains(event.target as Node)) setQuickOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setQuickOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [quickOpen])

  useEffect(() => {
    setQuickOpen(false)
  }, [pathname])

  const go = (to: string) => {
    setQuickOpen(false)
    navigate(to)
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-btn mobile-menu"
          onClick={onOpenMenu}
          aria-label="打开导航"
        >
          <Menu size={18} strokeWidth={1.8} />
        </button>
        <span className="topbar-title">{PAGE_TITLES[pathname] ?? '工作台'}</span>
        <span className="topbar-crumb">/ {formatTodayLong()}</span>
      </div>

      <button type="button" className="topbar-search" onClick={onOpenSearch}>
        <Search size={14} strokeWidth={1.8} />
        <span className="topbar-search-label">搜索应用或操作</span>
        <span className="kbd">Ctrl K</span>
      </button>

      <div className="topbar-actions">
        <div className="topbar-divider" />
        <div style={{ position: 'relative' }} ref={quickRef}>
          <button
            type="button"
            className="btn btn-secondary btn-sm topbar-hide-mobile"
            onClick={() => setQuickOpen((current) => !current)}
            aria-haspopup="menu"
            aria-expanded={quickOpen}
          >
            <Plus size={14} strokeWidth={2} />
            新建
          </button>
          {quickOpen ? (
            <div
              className="menu"
              role="menu"
              style={{ position: 'absolute', top: 36, right: 0, zIndex: 50 }}
            >
              <div className="menu-label">新建</div>
              <button type="button" className="menu-item" onClick={() => go('/todos?new=1')}>
                <ListTodo size={14} strokeWidth={1.8} />
                待办事项
              </button>
              <button type="button" className="menu-item" onClick={() => go('/watch?new=1')}>
                <Clapperboard size={14} strokeWidth={1.8} />
                稍后看视频
              </button>
              <button type="button" className="menu-item" onClick={() => go('/timetable?new=1')}>
                <CalendarPlus size={14} strokeWidth={1.8} />
                课程
              </button>
              <div className="menu-separator" />
              <button type="button" className="menu-item" onClick={() => go('/apps?new=1')}>
                <SquarePlus size={14} strokeWidth={1.8} />
                应用快捷方式
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  )
}
