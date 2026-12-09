import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  FolderPlus,
  LayoutGrid,
  List,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { AppFolderDialog } from '../components/AppFolderDialog'
import { AppIcon } from '../components/AppIcon'
import { AppTile } from '../components/AppTile'
import { Modal } from '../components/Modal'
import { WidgetFrame } from '../components/WidgetFrame'
import { orderPinnedApps } from '../core/apps'
import { dayIndexMondayFirst, greeting, todayKey } from '../core/date'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { AppFolder, AppLink, Course, Settings, Todo, Video } from '../core/types'
import { uid } from '../core/utils'
import { activeInWeek, teachingWeekFor } from '../core/weeks'
import { getOrderedWidgets } from '../widgets/registry'
import { resolveWidgetSpan } from '../widgets/registry'
import { courseFitsPeriods, coursesForDay } from '../widgets/schedule'
import { createSeedData } from '../data/seed'

const WIDGET_ROUTES: Record<string, string> = {
  timetable: '/timetable',
  todos: '/todos',
  watchlist: '/watch',
}

export function DashboardPage() {
  const navigate = useNavigate()
  const seed = useMemo(() => createSeedData(), [])
  const [settings, setSettings] = useStoredState<Settings>(STORE_KEYS.settings, seed.settings)
  const [apps] = useStoredState<AppLink[]>(STORE_KEYS.apps, seed.apps)
  const [courses] = useStoredState<Course[]>(STORE_KEYS.courses, seed.courses)
  const [todos] = useStoredState<Todo[]>(STORE_KEYS.todos, seed.todos)
  const [videos] = useStoredState<Video[]>(STORE_KEYS.videos, seed.videos)
  const [draggingAppId, setDraggingAppId] = useState<string | null>(null)
  const [dragOverAppId, setDragOverAppId] = useState<string | null>(null)
  const [dropFolderId, setDropFolderId] = useState<string | null>(null)
  const [openFolderId, setOpenFolderId] = useState<string | null>(null)
  const [folderDialogOpen, setFolderDialogOpen] = useState(false)
  const [editingFolder, setEditingFolder] = useState<AppFolder | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const previousAppRects = useRef(new Map<string, DOMRect>())

  const widgets = getOrderedWidgets(settings).filter(
    (widget) => !settings.hiddenWidgets.includes(widget.id),
  )
  const pinnedApps = orderPinnedApps(apps, settings.pinnedOrder)
  const compact = settings.appDisplayMode === 'icons'
  const claimedFolderApps = new Set<string>()
  const folders = settings.appFolders
    .map((folder) => {
      const folderApps = folder.appIds
        .map((id) => pinnedApps.find((app) => app.id === id))
        .filter((app): app is AppLink => Boolean(app) && !claimedFolderApps.has(app!.id))
      folderApps.forEach((app) => claimedFolderApps.add(app.id))
      return { ...folder, apps: folderApps }
    })
    .filter((folder) => folder.apps.length > 0)
  const freeApps = pinnedApps.filter((app) => !claimedFolderApps.has(app.id))
  const openFolder = folders.find((folder) => folder.id === openFolderId) ?? null
  const launcherCount = freeApps.length + folders.length
  const today = dayIndexMondayFirst()
  const teachingWeek = teachingWeekFor(new Date(), settings.semesterStart)
  const todayCourses = coursesForDay(courses, today).filter(
    (course) => activeInWeek(course.weeks, teachingWeek) && courseFitsPeriods(course, settings.periods),
  )
  const openTodos = todos.filter((todo) => !todo.done)
  const todayTodos = openTodos.filter((todo) => todo.due === todayKey())
  const pendingVideos = videos.filter((video) => video.status !== 'done')
  const doneTodos = todos.filter((todo) => todo.done).length
  const progress = todos.length === 0 ? 0 : Math.round((doneTodos / todos.length) * 100)
  const displayName = settings.displayName.trim()
  const signature = settings.signature.trim()

  const summaryParts = [
    { count: todayCourses.length, label: '节课', strong: true },
    { count: openTodos.length, label: '项待办', strong: true },
    { count: pendingVideos.length, label: '个视频待看', strong: false },
  ].filter((part) => part.count > 0)

  const moveOrder = (ids: string[], sourceId: string, targetId: string): string[] | null => {
    const from = ids.indexOf(sourceId)
    const to = ids.indexOf(targetId)
    if (from < 0 || to < 0 || from === to) return null
    const next = [...ids]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    return next
  }

  const captureAppPositions = () => {
    const grid = gridRef.current
    if (!grid) return
    const positions = new Map<string, DOMRect>()
    grid.querySelectorAll<HTMLElement>('[data-app-id]').forEach((element) => {
      const id = element.dataset.appId
      if (id) positions.set(id, element.getBoundingClientRect())
    })
    previousAppRects.current = positions
  }

  const reorderPinnedApps = (sourceId: string, targetId: string) => {
    const next = moveOrder(pinnedApps.map((app) => app.id), sourceId, targetId)
    if (!next) return
    setSettings((current) => ({ ...current, pinnedOrder: next }))
  }

  const endAppDrag = () => {
    setDraggingAppId(null)
    setDragOverAppId(null)
    setDropFolderId(null)
  }

  const handleGridDrop = (event: React.DragEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (target.closest('[data-app-id], .app-folder-card, .app-card-add, .app-add-compact')) {
      return
    }
    event.preventDefault()
    const sourceId = event.dataTransfer.getData('text/plain') || draggingAppId
    if (sourceId && gridRef.current) {
      let nearestId = ''
      let nearestDistance = Number.POSITIVE_INFINITY
      gridRef.current.querySelectorAll<HTMLElement>('[data-app-id]').forEach((element) => {
        const id = element.dataset.appId
        if (!id) return
        const rect = element.getBoundingClientRect()
        const dx = event.clientX - (rect.left + rect.width / 2)
        const dy = event.clientY - (rect.top + rect.height / 2)
        const distance = dx * dx + dy * dy
        if (distance < nearestDistance) {
          nearestDistance = distance
          nearestId = id
        }
      })
      if (nearestId) {
        captureAppPositions()
        reorderPinnedApps(sourceId, nearestId)
      }
    }
    endAppDrag()
  }

  useLayoutEffect(() => {
    const grid = gridRef.current
    const previous = previousAppRects.current
    if (!grid || previous.size === 0) return
    const next = new Map<string, DOMRect>()
    grid.querySelectorAll<HTMLElement>('[data-app-id]').forEach((element) => {
      const id = element.dataset.appId
      if (id) next.set(id, element.getBoundingClientRect())
    })
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const [id, rect] of next) {
      const before = previous.get(id)
      if (!before) continue
      const dx = before.left - rect.left
      const dy = before.top - rect.top
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
      if (reduceMotion) continue
      const element = grid.querySelector<HTMLElement>(`[data-app-id="${CSS.escape(id)}"]`)
      element?.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: 'translate(0, 0)' },
        ],
        { duration: 160, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' },
      )
    }
    previousAppRects.current = next
  }, [settings.pinnedOrder])

  const addAppToFolder = (appId: string, folderId: string) => {
    if (!pinnedApps.some((app) => app.id === appId)) return
    setSettings((current) => ({
      ...current,
      appFolders: current.appFolders.map((folder) => ({
        ...folder,
        appIds:
          folder.id === folderId
            ? Array.from(new Set([...folder.appIds, appId]))
            : folder.appIds.filter((id) => id !== appId),
      })),
    }))
    toast('已加入文件夹')
  }

  const openNewFolder = () => {
    setEditingFolder(null)
    setFolderDialogOpen(true)
  }

  const openEditFolder = (folder: AppFolder) => {
    setOpenFolderId(null)
    setEditingFolder(folder)
    setFolderDialogOpen(true)
  }

  const handleSaveFolder = (name: string, appIds: string[]) => {
    const folderId = editingFolder?.id ?? uid('folder')
    setSettings((current) => {
      const nextFolders = current.appFolders.map((folder) => ({
        ...folder,
        appIds: folder.id === folderId ? folder.appIds : folder.appIds.filter((id) => !appIds.includes(id)),
      }))
      const nextFolder = { id: folderId, name, appIds }
      const index = nextFolders.findIndex((folder) => folder.id === folderId)
      if (index >= 0) nextFolders[index] = nextFolder
      else nextFolders.push(nextFolder)
      return {
        ...current,
        appFolders: nextFolders.filter((folder) => folder.appIds.length > 0),
      }
    })
    setFolderDialogOpen(false)
    setEditingFolder(null)
    toast(editingFolder ? '文件夹已更新' : '文件夹已创建')
  }

  const handleDeleteFolder = () => {
    if (!editingFolder) return
    setSettings((current) => ({
      ...current,
      appFolders: current.appFolders.filter((folder) => folder.id !== editingFolder.id),
    }))
    setFolderDialogOpen(false)
    setEditingFolder(null)
    toast('文件夹已解散')
  }

  return (
    <div className="page">
      <section className="dashboard-hero fade-up">
        <div className="hero-copy">
          {signature ? (
            <p className="hero-signature">
              <span>{signature}</span>
            </p>
          ) : null}
          <h1 className="hero-title">
            {displayName ? `${greeting()}，${displayName}。` : `${greeting()}。`}
            <br />
            把今天安放好。
          </h1>
          <div className="hero-subtitle">
            {summaryParts.length === 0 ? (
              <span>今天没有安排，给自己留一点空白。</span>
            ) : (
              <span>
                今天有
                {summaryParts.map((part, index) => (
                  <span key={part.label}>
                    {' '}
                    <strong>{part.count}</strong> {part.label}
                    {index < summaryParts.length - 1 ? '，' : '。'}
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>

        <div className="hero-side">
          <div
            className="hero-ring"
            style={{ '--progress': progress } as React.CSSProperties}
            role="img"
            aria-label={`待办完成度 ${progress}%`}
          >
            <div className="hero-ring-inner">
              <span className="hero-ring-value">{progress}%</span>
              <span className="hero-ring-label">Done</span>
            </div>
          </div>
          <div className="hero-metrics">
            <div className="hero-metric" data-tone="accent">
              <span className="hero-metric-value">{todayTodos.length}</span>
              <span className="hero-metric-label">今日待办</span>
            </div>
            <div className="hero-metric">
              <span className="hero-metric-value">{todayCourses.length}</span>
              <span className="hero-metric-label">今日课程</span>
            </div>
            <div className="hero-metric">
              <span className="hero-metric-value">{pendingVideos.length}</span>
              <span className="hero-metric-label">待看视频</span>
            </div>
          </div>
        </div>
      </section>

      <section className="launcher-section" aria-labelledby="launcher-title">
        <div className="section-heading">
          <h2 className="section-title" id="launcher-title">
            常用应用
            <span className="section-count">{pinnedApps.length.toString().padStart(2, '0')}</span>
          </h2>
          <div className="launcher-head-actions">
            <div className="app-view-toggle" role="group" aria-label="常用应用展示方式">
              <button
                type="button"
                data-active={!compact}
                aria-pressed={!compact}
                title="详细展示"
                aria-label="详细展示"
                onClick={() => setSettings((current) => ({ ...current, appDisplayMode: 'detail' }))}
              >
                <List size={13} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                data-active={compact}
                aria-pressed={compact}
                title="仅显示图标"
                aria-label="仅显示图标"
                onClick={() => setSettings((current) => ({ ...current, appDisplayMode: 'icons' }))}
              >
                <LayoutGrid size={13} strokeWidth={1.8} />
              </button>
            </div>
            <button type="button" className="section-link" onClick={openNewFolder}>
              <FolderPlus size={12} strokeWidth={1.8} />
              新建文件夹
            </button>
            <button type="button" className="section-link" onClick={() => navigate('/apps')}>
              管理应用
              <ArrowUpRight size={12} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <div
          className="app-grid"
          data-mode={compact ? 'icons' : 'detail'}
          ref={gridRef}
          onDragOver={(event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
          }}
          onDrop={handleGridDrop}
        >
          {freeApps.map((app) => (
            <AppTile
              key={app.id}
              app={app}
              compact={compact}
              draggable
              dragging={draggingAppId === app.id}
              dragOver={dragOverAppId === app.id && draggingAppId !== app.id}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', app.id)
                event.dataTransfer.setDragImage(event.currentTarget, 18, 18)
                setDraggingAppId(app.id)
                setDropFolderId(null)
              }}
              onDragEnd={endAppDrag}
              onDragOver={(event) => {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                if (dragOverAppId !== app.id) setDragOverAppId(app.id)
                setDropFolderId(null)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDragOverAppId(null)
                }
              }}
              onDrop={(event) => {
                event.preventDefault()
                const sourceId = event.dataTransfer.getData('text/plain') || draggingAppId
                if (sourceId) {
                  captureAppPositions()
                  reorderPinnedApps(sourceId, app.id)
                }
                endAppDrag()
              }}
            />
          ))}

          {folders.map((folder) => (
            <button
              type="button"
              className={compact ? 'app-folder-card app-folder-card-compact' : 'app-folder-card'}
              data-drop-target={dropFolderId === folder.id}
              key={folder.id}
              title={`打开文件夹 ${folder.name}；拖入应用可收纳`}
              aria-label={`打开文件夹 ${folder.name}，${folder.apps.length} 个应用`}
              onClick={() => setOpenFolderId(folder.id)}
              onDragOver={(event) => {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropFolderId(folder.id)
                setDragOverAppId(null)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDropFolderId(null)
                }
              }}
              onDrop={(event) => {
                event.preventDefault()
                const sourceId = event.dataTransfer.getData('text/plain') || draggingAppId
                if (sourceId) addAppToFolder(sourceId, folder.id)
                endAppDrag()
              }}
            >
              <span className="app-folder-icon">
                <span className="app-folder-mini-grid">
                  {folder.apps.slice(0, 4).map((app) => (
                    <AppIcon
                      key={app.id}
                      icon={app.icon}
                      image={app.iconImage}
                      tone={app.tone}
                      size={compact ? 20 : 18}
                    />
                  ))}
                </span>
              </span>
              {!compact ? (
                <span className="app-card-copy">
                  <span className="app-card-name">{folder.name}</span>
                  <span className="app-card-desc">{folder.apps.length} 个应用</span>
                </span>
              ) : null}
              {!compact ? (
                <ArrowUpRight className="app-card-arrow" size={14} strokeWidth={1.7} />
              ) : null}
            </button>
          ))}

          {launcherCount < 8 ? (
            <button
              type="button"
              className={compact ? 'app-add-compact' : 'app-card-add'}
              onClick={() => navigate('/apps?new=1')}
              aria-label="添加应用"
              title="添加应用"
            >
              <Plus size={14} strokeWidth={1.9} />
              {!compact ? '添加应用' : null}
            </button>
          ) : null}
        </div>
      </section>

      <Modal
        open={openFolder !== null}
        title={openFolder?.name ?? '文件夹'}
        subtitle={openFolder ? `${openFolder.apps.length} 个应用` : undefined}
        onClose={() => setOpenFolderId(null)}
        footerSpread
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => openFolder && openEditFolder(openFolder)}
            >
              整理文件夹
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setOpenFolderId(null)}>
              完成
            </button>
          </>
        }
      >
        <div className="app-folder-overlay-grid">
          {openFolder?.apps.map((app) => (
            <AppTile key={app.id} app={app} />
          ))}
        </div>
      </Modal>

      <AppFolderDialog
        open={folderDialogOpen}
        folder={editingFolder}
        apps={pinnedApps}
        onClose={() => {
          setFolderDialogOpen(false)
          setEditingFolder(null)
        }}
        onSave={handleSaveFolder}
        onDelete={editingFolder ? handleDeleteFolder : undefined}
      />

      <div className="widget-grid">
        {widgets.map((widget) => {
          const Widget = widget.component
          return (
            <WidgetFrame
              key={widget.id}
              widget={widget}
              span={resolveWidgetSpan(settings, widget)}
              onOpen={() => navigate(WIDGET_ROUTES[widget.id] ?? '/')}
            >
              <Widget onNavigate={navigate} />
            </WidgetFrame>
          )
        })}
        {widgets.length === 0 ? (
          <section className="widget" style={{ gridColumn: 'span 12', minHeight: 180 }}>
            <div className="empty-state">
              <div className="empty-state-icon">
                <Sparkles size={17} strokeWidth={1.8} />
              </div>
              <div className="empty-state-title">组件都被收起来了</div>
              <div className="empty-state-desc">去设置里重新打开需要的组件。</div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate('/settings')}
              >
                打开设置
              </button>
            </div>
          </section>
        ) : null}
      </div>

      <div className="desk-note">
        <ShieldCheck size={13} strokeWidth={1.7} />
        <span>
          <strong>本地优先</strong> · 数据只保存在这台设备的浏览器里，可随时导出备份
        </span>
      </div>
    </div>
  )
}
