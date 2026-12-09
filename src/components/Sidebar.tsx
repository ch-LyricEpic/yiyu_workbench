import {
  CalendarClock,
  CalendarDays,
  Clapperboard,
  Grid2X2,
  LayoutDashboard,
  ListTodo,
  Moon,
  Settings2,
  Sun,
  Wifi,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { useResolvedTheme } from '../core/theme'
import type { Settings, Todo, Video } from '../core/types'
import { createSeedData } from '../data/seed'
import { BrandMark } from './BrandMark'

interface NavItemProps {
  to: string
  label: string
  icon: React.ReactNode
  badge?: number
  onNavigate: (to: string) => void
}

function NavItem({ to, label, icon, badge, onNavigate }: NavItemProps) {
  const { pathname } = useLocation()
  const active = to === '/' ? pathname === '/' : pathname.startsWith(to)
  return (
    <button
      type="button"
      className="nav-item"
      data-active={active}
      aria-current={active ? 'page' : undefined}
      onClick={() => onNavigate(to)}
    >
      {icon}
      <span>{label}</span>
      {badge ? <span className="nav-item-badge">{badge > 99 ? '99+' : badge}</span> : null}
    </button>
  )
}

export function Sidebar() {
  const navigate = useNavigate()
  const [settings] = useStoredState<Settings>(STORE_KEYS.settings, createSeedData().settings)
  const [todos] = useStoredState<Todo[]>(STORE_KEYS.todos, createSeedData().todos)
  const [videos] = useStoredState<Video[]>(STORE_KEYS.videos, createSeedData().videos)
  const { resolved, setMode } = useResolvedTheme()

  const openTodos = todos.filter((todo) => !todo.done).length
  const laterVideos = videos.filter((video) => video.status !== 'done').length
  const displayName = settings.displayName.trim() || '我的工作台'
  const avatarText = settings.displayName.trim()
    ? settings.displayName.trim().slice(0, 1).toUpperCase()
    : '隅'

  return (
    <aside className="sidebar" aria-label="主导航">
      <button
        type="button"
        className="brand"
        onClick={() => navigate('/')}
        aria-label="回到总览"
      >
        <BrandMark />
        <span className="brand-copy">
          <span className="brand-name-cn">一隅</span>
          <span className="brand-tag">Personal Workbench</span>
        </span>
      </button>

      <div className="sidebar-scroll">
        <nav aria-label="工作台">
          <div className="nav-group">
            <div className="nav-group-label">工作台</div>
            <NavItem
              to="/"
              label="总览"
              icon={<LayoutDashboard size={15} strokeWidth={1.8} />}
              onNavigate={navigate}
            />
            <NavItem
              to="/apps"
              label="应用库"
              icon={<Grid2X2 size={15} strokeWidth={1.8} />}
              onNavigate={navigate}
            />
          </div>

          <div className="nav-group">
            <div className="nav-group-label">我的空间</div>
            <NavItem
              to="/timetable"
              label="课程表"
              icon={<CalendarDays size={15} strokeWidth={1.8} />}
              onNavigate={navigate}
            />
            <NavItem
              to="/countdowns"
              label="倒数日"
              icon={<CalendarClock size={15} strokeWidth={1.8} />}
              onNavigate={navigate}
            />
            <NavItem
              to="/todos"
              label="待办事项"
              icon={<ListTodo size={15} strokeWidth={1.8} />}
              badge={openTodos}
              onNavigate={navigate}
            />
            <NavItem
              to="/watch"
              label="稍后看"
              icon={<Clapperboard size={15} strokeWidth={1.8} />}
              badge={laterVideos}
              onNavigate={navigate}
            />
            <NavItem
              to="/transfer"
              label="局域网传输"
              icon={<Wifi size={15} strokeWidth={1.8} />}
              onNavigate={navigate}
            />
          </div>
        </nav>
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-utility">
          <NavItem
            to="/settings"
            label="设置"
            icon={<Settings2 size={15} strokeWidth={1.8} />}
            onNavigate={navigate}
          />
          <button
            type="button"
            className="icon-btn"
            onClick={() => setMode(resolved === 'dark' ? 'light' : 'dark')}
            title={resolved === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            aria-label={resolved === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          >
            {resolved === 'dark' ? (
              <Sun size={15} strokeWidth={1.8} />
            ) : (
              <Moon size={15} strokeWidth={1.8} />
            )}
          </button>
        </div>
        <button
          type="button"
          className="profile-button"
          onClick={() => navigate('/settings')}
          aria-label="打开个人设置"
        >
          <span className="avatar">{avatarText}</span>
          <span className="profile-copy">
            <span className="profile-name">{displayName}</span>
            <span className="profile-caption">{settings.workspaceName}</span>
          </span>
        </button>
      </div>
    </aside>
  )
}
