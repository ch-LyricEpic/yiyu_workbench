import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import {
  Boxes,
  CalendarDays,
  Check,
  ChevronDown,
  Database,
  Download,
  GripVertical,
  Image as ImageIcon,
  ImageOff,
  Keyboard,
  Laptop,
  Link2,
  Loader2,
  Monitor,
  Moon,
  Move,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { TimetableSettingsDialog } from '../components/TimetableSettingsDialog'
import { WallpaperPositionDialog } from '../components/WallpaperPositionDialog'
import { isDesktop } from '../core/desktop'
import { wallpaperTransform } from '../core/wallpaper'
import {
  isWallpaperUrl,
  prepareWallpaper,
  probeWallpaperUrl,
  wallpaperCssValue,
} from '../core/image'
import {
  STORE_KEYS,
  applyBackup,
  clearWorkspace,
  downloadBackup,
  parseBackup,
  resetToSample,
  useStoredState,
} from '../core/storage'
import { toast } from '../core/toast'
import { periodsSummary } from '../core/periods'
import { UI_SCALES } from '../core/ui'
import type { AppLink, Course, Settings, ThemeMode, Todo, Video } from '../core/types'
import { semesterStartDefault, teachingWeekFor } from '../core/weeks'
import { createSeedData } from '../data/seed'
import { getOrderedWidgets, resolveWidgetSpan, WIDGET_SPANS } from '../widgets/registry'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const THEMES: Array<{ value: ThemeMode; label: string; icon: React.ReactNode }> = [
  { value: 'light', label: '浅色', icon: <Sun size={13} strokeWidth={1.8} /> },
  { value: 'dark', label: '深色', icon: <Moon size={13} strokeWidth={1.8} /> },
  { value: 'system', label: '跟随系统', icon: <Monitor size={13} strokeWidth={1.8} /> },
]

function SettingsSection({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode
  title: string
  description: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const bodyId = useId()

  return (
    <section className="settings-section" data-open={open}>
      <button
        type="button"
        className="settings-section-head"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="settings-section-icon">{icon}</span>
        <span className="settings-section-copy">
          <span className="settings-section-title">{title}</span>
          <span className="settings-section-desc">{description}</span>
        </span>
        <ChevronDown className="settings-section-chevron" size={16} strokeWidth={1.8} />
      </button>
      {open ? (
        <div className="settings-section-body" id={bodyId}>
          {children}
        </div>
      ) : null}
    </section>
  )
}

export function SettingsPage() {
  const seed = createSeedData()
  const [settings, setSettings] = useStoredState<Settings>(STORE_KEYS.settings, seed.settings)
  const [apps] = useStoredState<AppLink[]>(STORE_KEYS.apps, seed.apps)
  const [courses] = useStoredState<Course[]>(STORE_KEYS.courses, seed.courses)
  const [todos] = useStoredState<Todo[]>(STORE_KEYS.todos, seed.todos)
  const [videos] = useStoredState<Video[]>(STORE_KEYS.videos, seed.videos)
  const fileRef = useRef<HTMLInputElement>(null)
  const wallpaperInputRef = useRef<HTMLInputElement>(null)
  const [resetConfirm, setResetConfirm] = useState(false)
  const [clearConfirm, setClearConfirm] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [imageDraft, setImageDraft] = useState(() =>
    /^https?:\/\//i.test(settings.backgroundImage) ? settings.backgroundImage : '',
  )
  const [imageBusy, setImageBusy] = useState(false)
  const [imageError, setImageError] = useState('')
  const [draggingWidgetId, setDraggingWidgetId] = useState<string | null>(null)
  const [dragOverWidgetId, setDragOverWidgetId] = useState<string | null>(null)
  const [opacityDraft, setOpacityDraft] = useState(settings.backgroundOpacity)
  const [blurDraft, setBlurDraft] = useState(settings.backgroundBlur)
  const [scaleDraft, setScaleDraft] = useState(settings.backgroundScale)
  const [positioning, setPositioning] = useState<{
    image: string
    x: number
    y: number
    scale: number
  } | null>(null)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const wallpaperStyle = wallpaperCssValue(settings.backgroundImage)
  const standalone =
    typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches
  const desktop = isDesktop()
  const widgets = getOrderedWidgets(settings)
  const currentTeachingWeek = teachingWeekFor(new Date(), settings.semesterStart)
  const openTodos = todos.filter((todo) => !todo.done).length
  const pendingVideos = videos.filter((video) => video.status !== 'done').length

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  useEffect(() => {
    if (/^https?:\/\//i.test(settings.backgroundImage)) {
      setImageDraft(settings.backgroundImage)
    }
  }, [settings.backgroundImage])

  useEffect(() => {
    setOpacityDraft(settings.backgroundOpacity)
  }, [settings.backgroundOpacity])

  useEffect(() => {
    setBlurDraft(settings.backgroundBlur)
  }, [settings.backgroundBlur])

  useEffect(() => {
    setScaleDraft(settings.backgroundScale)
  }, [settings.backgroundScale])

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }))
  }

  const commitOpacity = () => {
    if (opacityDraft !== settings.backgroundOpacity) {
      update('backgroundOpacity', opacityDraft)
    }
  }

  const commitBlur = () => {
    if (blurDraft !== settings.backgroundBlur) {
      update('backgroundBlur', blurDraft)
    }
  }

  const commitScale = () => {
    if (scaleDraft !== settings.backgroundScale) {
      update('backgroundScale', scaleDraft)
    }
  }

  const handleConfirmPosition = (position: { x: number; y: number }, scale: number) => {
    if (!positioning) return
    const image = positioning.image
    setSettings((current) => ({
      ...current,
      backgroundImage: image,
      backgroundPositionX: position.x,
      backgroundPositionY: position.y,
      backgroundScale: scale,
      backgroundOpacity: current.backgroundImage ? current.backgroundOpacity : 35,
    }))
    setImageDraft(image.startsWith('data:') ? '' : image)
    setPositioning(null)
    toast('背景图片已更新')
  }

  const handleAdjustPosition = () => {
    if (!settings.backgroundImage) return
    setPositioning({
      image: settings.backgroundImage,
      x: settings.backgroundPositionX,
      y: settings.backgroundPositionY,
      scale: settings.backgroundScale,
    })
  }

  const moveWidget = (id: string, direction: -1 | 1) => {
    const ids = widgets.map((widget) => widget.id)
    const index = ids.indexOf(id)
    const nextIndex = index + direction
    if (index < 0 || nextIndex < 0 || nextIndex >= ids.length) return
    ;[ids[index], ids[nextIndex]] = [ids[nextIndex], ids[index]]
    update('widgetOrder', ids)
  }

  const reorderWidget = (sourceId: string, targetId: string) => {
    const ids = widgets.map((widget) => widget.id)
    const from = ids.indexOf(sourceId)
    const to = ids.indexOf(targetId)
    if (from < 0 || to < 0 || from === to) return
    const [moved] = ids.splice(from, 1)
    ids.splice(to, 0, moved)
    update('widgetOrder', ids)
  }

  const endWidgetDrag = () => {
    setDraggingWidgetId(null)
    setDragOverWidgetId(null)
  }

  const setWidgetSpan = (id: string, span: number) => {
    setSettings((current) => ({
      ...current,
      widgetSpans: { ...current.widgetSpans, [id]: span },
    }))
  }

  const toggleWidget = (id: string, visible: boolean) => {
    setSettings((current) => {
      const hidden = new Set(current.hiddenWidgets)
      if (visible) hidden.delete(id)
      else hidden.add(id)
      return { ...current, hiddenWidgets: Array.from(hidden) }
    })
  }

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const text = await file.text()
    const result = parseBackup(text)
    if (!result.ok) {
      toast(result.error, 'info')
      return
    }
    applyBackup(result.file)
    toast('备份已导入')
  }

  const handleReset = () => {
    if (!resetConfirm) {
      setResetConfirm(true)
      return
    }
    resetToSample()
    setResetConfirm(false)
    toast('已恢复示例数据')
  }

  const handleClear = () => {
    if (!clearConfirm) {
      setClearConfirm(true)
      return
    }
    clearWorkspace()
    setClearConfirm(false)
    toast('内容已清空，设置保留')
  }

  const handleInstall = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') setInstallPrompt(null)
  }

  const handleWallpaperFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImageBusy(true)
    setImageError('')
    try {
      const dataUrl = await prepareWallpaper(file)
      setPositioning({ image: dataUrl, x: 50, y: 50, scale: 100 })
    } catch (error) {
      const message = error instanceof Error ? error.message : '图片处理失败，请换一张试试。'
      setImageError(message)
      toast(message, 'info')
    } finally {
      setImageBusy(false)
    }
  }

  const handleApplyImageUrl = async () => {
    const value = imageDraft.trim()
    if (!isWallpaperUrl(value)) {
      setImageError('请输入 http(s) 图片链接，或直接上传本地图片。')
      return
    }
    setImageBusy(true)
    setImageError('')
    try {
      await probeWallpaperUrl(value)
      setPositioning({ image: value, x: 50, y: 50, scale: 100 })
    } catch (error) {
      const message = error instanceof Error ? error.message : '图片加载失败。'
      setImageError(message)
      toast(message, 'info')
    } finally {
      setImageBusy(false)
    }
  }

  const handleRemoveWallpaper = () => {
    setSettings((current) => ({ ...current, backgroundImage: '' }))
    setImageDraft('')
    setImageError('')
    toast('背景图片已移除')
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Preferences"
        title="设置"
        subtitle="把工作台调成适合你的样子。所有更改会立即保存在本地。"
      />

      <div className="settings-layout">
        <SettingsSection
          icon={<Laptop size={16} strokeWidth={1.7} />}
          title="个人与工作台"
          description="这些信息只用于界面上的称呼和签名，不会上传。"
        >
          <div className="form-grid">
            <div className="field">
              <label className="field-label" htmlFor="settings-name">
                你的名字
              </label>
              <input
                id="settings-name"
                className="input"
                value={settings.displayName}
                onChange={(event) => update('displayName', event.target.value)}
                placeholder="留空也可以"
                maxLength={20}
              />
              <span className="field-hint">显示在问候语和左下角。</span>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="settings-workspace">
                工作台名称
              </label>
              <input
                id="settings-workspace"
                className="input"
                value={settings.workspaceName}
                onChange={(event) => update('workspaceName', event.target.value)}
                placeholder="一隅工作台"
                maxLength={24}
              />
              <span className="field-hint">显示在侧栏签名处。</span>
            </div>
            <div className="field span-2">
              <label className="field-label" htmlFor="settings-signature">
                个性签名
              </label>
              <input
                id="settings-signature"
                className="input"
                value={settings.signature}
                onChange={(event) => update('signature', event.target.value)}
                placeholder="写一句自己的话"
                maxLength={60}
              />
              <span className="field-hint">显示在主页问候语上方；留空则不显示。</span>
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Sun size={16} strokeWidth={1.7} />}
          title="外观"
          description="默认跟随系统，也可以固定主题，并调整全局缩放。"
        >
          <div className="settings-row">
            <div className="settings-row-copy">
              <span className="settings-row-title">主题</span>
              <span className="settings-row-desc">深色模式使用同样的层级与发丝线。</span>
            </div>
            <div className="segmented">
              {THEMES.map((item) => (
                <button
                  type="button"
                  key={item.value}
                  data-active={settings.theme === item.value}
                  onClick={() => update('theme', item.value)}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="settings-row">
            <div className="settings-row-copy">
              <span className="settings-row-title">界面缩放</span>
              <span className="settings-row-desc">
                同步放大或缩小文字、间距和控件；桌面端使用原生缩放并锁定比例。
              </span>
            </div>
            <div className="segmented">
              {UI_SCALES.map((scale) => (
                <button
                  type="button"
                  key={scale}
                  data-active={settings.uiScale === scale}
                  onClick={() => update('uiScale', scale)}
                >
                  {scale}%
                </button>
              ))}
            </div>
          </div>
          <div className="settings-row">
            <div className="settings-row-copy">
              <span className="settings-row-title">在课程表中显示周末</span>
              <span className="settings-row-desc">关闭后会专注于周一到周五。</span>
            </div>
            <span className="switch">
              <input
                type="checkbox"
                checked={settings.showWeekends}
                onChange={(event) => update('showWeekends', event.target.checked)}
                aria-label="显示周末"
              />
              <span className="switch-track" />
            </span>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<CalendarDays size={16} strokeWidth={1.7} />}
          title="学期与课表"
          description="开学日期决定教学周；节数和每节课的时间可以自定义。"
        >
          <div className="settings-row">
            <div className="settings-row-copy">
              <span className="settings-row-title">开学日期</span>
              <span className="settings-row-desc">
                {settings.semesterStart
                  ? currentTeachingWeek !== null && currentTeachingWeek >= 1
                    ? `按这个日期计算，现在是第 ${currentTeachingWeek} 教学周。`
                    : '第 1 教学周还没开始；课表会显示「开学前」。'
                  : '留空时不按周过滤；从 URP 导入课程时会自动填写。'}
              </span>
            </div>
            <div className="settings-date-row">
              <input
                type="date"
                className="input settings-date"
                value={settings.semesterStart}
                onChange={(event) => update('semesterStart', event.target.value)}
                aria-label="开学日期"
              />
              {settings.semesterStart ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => update('semesterStart', '')}
                >
                  清除
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => update('semesterStart', semesterStartDefault())}
                >
                  用本周一
                </button>
              )}
            </div>
          </div>
          <div className="settings-row">
            <div className="settings-row-copy">
              <span className="settings-row-title">课程表结构</span>
              <span className="settings-row-desc">{periodsSummary(settings.periods)}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setScheduleOpen(true)}
            >
              <Settings2 size={13} strokeWidth={1.8} />
              自定义
            </button>
          </div>
          <div className="settings-inline-note">
            <CalendarDays size={13} strokeWidth={1.7} />
            <span>
              周次支持单双周；节次数、每节起止时间和开学日期都在「自定义」里调整。
            </span>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<ImageIcon size={16} strokeWidth={1.7} />}
          title="背景"
          description="给工作台换一张背景图。图片只保存在本地，不会上传到任何服务。"
        >
          <div className="wallpaper-setting">
            <div className="wallpaper-preview" data-empty={!wallpaperStyle}>
              {wallpaperStyle ? (
                <div
                  className="wallpaper-preview-image"
                  style={{
                    backgroundImage: wallpaperStyle,
                    backgroundPosition: 'center',
                    opacity: opacityDraft / 100,
                    filter:
                      blurDraft > 0
                        ? `blur(${Math.max(0.5, blurDraft * 0.35)}px)`
                        : undefined,
                    transform: wallpaperTransform(
                      settings.backgroundPositionX,
                      settings.backgroundPositionY,
                      (scaleDraft / 100) * (blurDraft > 0 ? 1.04 : 1),
                    ),
                  }}
                />
              ) : (
                <div className="wallpaper-preview-empty">
                  <ImageIcon size={20} strokeWidth={1.6} />
                  <span>还没有背景图片</span>
                </div>
              )}
              <span className="wallpaper-preview-badge">
                {wallpaperStyle ? `${opacityDraft}%` : 'OFF'}
              </span>
            </div>

            <div className="wallpaper-controls">
              <div className="wallpaper-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => wallpaperInputRef.current?.click()}
                  disabled={imageBusy}
                >
                  {imageBusy ? (
                    <Loader2 className="spin" size={13} strokeWidth={1.8} />
                  ) : (
                    <Upload size={13} strokeWidth={1.8} />
                  )}
                  {imageBusy ? '处理中…' : '上传图片'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleRemoveWallpaper}
                  disabled={!settings.backgroundImage || imageBusy}
                >
                  <ImageOff size={13} strokeWidth={1.8} />
                  移除背景
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleAdjustPosition}
                  disabled={!settings.backgroundImage || imageBusy}
                >
                  <Move size={13} strokeWidth={1.8} />
                  调整位置
                </button>
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  hidden
                  onChange={(event) => void handleWallpaperFile(event)}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="settings-wallpaper-url">
                  图片链接
                  <span className="field-hint">可选</span>
                </label>
                <div className="wallpaper-url-row">
                  <div className="wallpaper-url-input">
                    <Link2 size={13} strokeWidth={1.8} />
                    <input
                      id="settings-wallpaper-url"
                      value={imageDraft}
                      onChange={(event) => {
                        setImageDraft(event.target.value)
                        if (imageError) setImageError('')
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          void handleApplyImageUrl()
                        }
                      }}
                      placeholder="https://images.example.com/wallpaper.jpg"
                      spellCheck={false}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleApplyImageUrl()}
                    disabled={imageBusy || !imageDraft.trim()}
                  >
                    {imageBusy ? '检查中…' : '应用'}
                  </button>
                </div>
                <span className="field-hint">
                  也可以直接上传本地图片；最长边会保留到 2560px，建议横向 2560×1440 以上。
                </span>
              </div>

              <div className="field">
                <span className="field-label">显示范围</span>
                <div className="segmented">
                  <button
                    type="button"
                    data-active={settings.backgroundScope === 'full'}
                    onClick={() => update('backgroundScope', 'full')}
                    disabled={!wallpaperStyle}
                  >
                    全屏
                  </button>
                  <button
                    type="button"
                    data-active={settings.backgroundScope === 'content'}
                    onClick={() => update('backgroundScope', 'content')}
                    disabled={!wallpaperStyle}
                  >
                    仅内容区
                  </button>
                </div>
                <span className="field-hint">
                  仅内容区时，背景图从侧栏右侧、顶栏下方开始显示。
                </span>
              </div>

              <div className="wallpaper-opacity">
                <div className="wallpaper-opacity-head">
                  <span>背景缩放</span>
                  <strong>{scaleDraft}%</strong>
                </div>
                <input
                  type="range"
                  min={100}
                  max={200}
                  step={1}
                  value={scaleDraft}
                  onChange={(event) => setScaleDraft(Number(event.target.value))}
                  onPointerUp={commitScale}
                  onKeyUp={commitScale}
                  onBlur={commitScale}
                  disabled={!wallpaperStyle}
                  aria-label="背景缩放比例"
                />
                <div className="wallpaper-opacity-scale">
                  <span>铺满</span>
                  <span>放大</span>
                </div>
              </div>

              <div className="wallpaper-opacity">
                <div className="wallpaper-opacity-head">
                  <span>背景不透明度</span>
                  <strong>{opacityDraft}%</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={opacityDraft}
                  onChange={(event) => setOpacityDraft(Number(event.target.value))}
                  onPointerUp={commitOpacity}
                  onKeyUp={commitOpacity}
                  onBlur={commitOpacity}
                  disabled={!wallpaperStyle}
                  aria-label="背景不透明度"
                />
                <div className="wallpaper-opacity-scale">
                  <span>更淡</span>
                  <span>更清楚</span>
                </div>
              </div>

              <div className="wallpaper-opacity">
                <div className="wallpaper-opacity-head">
                  <span>背景模糊</span>
                  <strong>{blurDraft}px</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={blurDraft}
                  onChange={(event) => setBlurDraft(Number(event.target.value))}
                  onPointerUp={commitBlur}
                  onKeyUp={commitBlur}
                  onBlur={commitBlur}
                  disabled={!wallpaperStyle}
                  aria-label="背景模糊强度"
                />
                <div className="wallpaper-opacity-scale">
                  <span>清晰</span>
                  <span>柔和</span>
                </div>
              </div>

              {imageError ? <p className="form-error">{imageError}</p> : null}
              <p className="wallpaper-note">
                上传图片或应用链接时会弹出定位框，拖动选择显示区域并用滑块缩放；之后可用「调整位置」重新打开。「仅内容区」会让图片避开侧栏和顶栏，模糊只作用于背景图，不影响文字。
              </p>
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Boxes size={16} strokeWidth={1.7} />}
          title="首页组件"
          description="拖动排序，并为每个组件分配宽度；每行最多三个。"
        >
          <div className="widget-settings-list">
            {widgets.map((widget, index) => {
              const visible = !settings.hiddenWidgets.includes(widget.id)
              const span = resolveWidgetSpan(settings, widget)
              const spanOptions = WIDGET_SPANS.filter(
                (option) =>
                  option >= (widget.minSpan ?? 4) && option <= (widget.maxSpan ?? 12),
              )
              return (
                <div
                  className="widget-setting-row"
                  data-dragging={draggingWidgetId === widget.id}
                  data-drag-over={dragOverWidgetId === widget.id && draggingWidgetId !== widget.id}
                  key={widget.id}
                  onDragOver={(event) => {
                    event.preventDefault()
                    event.dataTransfer.dropEffect = 'move'
                    if (dragOverWidgetId !== widget.id) setDragOverWidgetId(widget.id)
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setDragOverWidgetId(null)
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    const sourceId = event.dataTransfer.getData('text/plain') || draggingWidgetId
                    if (sourceId) reorderWidget(sourceId, widget.id)
                    endWidgetDrag()
                  }}
                >
                  <span
                    className="settings-drag-handle"
                    role="button"
                    tabIndex={0}
                    draggable
                    aria-label={`拖动 ${widget.title} 调整顺序，或使用上下方向键`}
                    title="拖动排序"
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', widget.id)
                      const row = event.currentTarget.closest('.widget-setting-row')
                      if (row instanceof HTMLElement) {
                        event.dataTransfer.setDragImage(row, 18, 18)
                      }
                      setDraggingWidgetId(widget.id)
                    }}
                    onDragEnd={endWidgetDrag}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                      event.preventDefault()
                      moveWidget(widget.id, event.key === 'ArrowUp' ? -1 : 1)
                    }}
                  >
                    <GripVertical size={14} strokeWidth={1.8} />
                  </span>
                  <span className="widget-setting-order">{String(index + 1).padStart(2, '0')}</span>
                  <div className="widget-setting-copy">
                    <span className="widget-setting-name">{widget.title}</span>
                    <span className="widget-setting-desc">{widget.description}</span>
                  </div>
                  <div className="widget-setting-controls">
                    <span className="widget-width-label">宽度</span>
                    <div
                      className="widget-width-toggle"
                      role="group"
                      aria-label={`${widget.title} 宽度`}
                    >
                      {spanOptions.map((option) => (
                        <button
                          type="button"
                          key={option}
                          data-active={span === option}
                          aria-pressed={span === option}
                          aria-label={
                            option === 4
                              ? '三分之一宽'
                              : option === 6
                                ? '二分之一宽'
                                : '整行宽'
                          }
                          title={
                            option === 4
                              ? '三分之一宽，每行三个'
                              : option === 6
                                ? '二分之一宽，每行两个'
                                : '独占一整行'
                          }
                          onClick={() => setWidgetSpan(widget.id, option)}
                        >
                          {option === 4 ? '1/3' : option === 6 ? '1/2' : '整行'}
                        </button>
                      ))}
                    </div>
                    <span className="switch">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(event) => toggleWidget(widget.id, event.target.checked)}
                        aria-label={`${visible ? '隐藏' : '显示'} ${widget.title}`}
                      />
                      <span className="switch-track" />
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="settings-inline-note">
            <Boxes size={13} strokeWidth={1.7} />
            <span>
              想增加组件？在 <code>src/widgets/</code> 下新建一个文件夹并导出{' '}
              <code>definition</code>，页面会自动发现它。
            </span>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Database size={16} strokeWidth={1.7} />}
          title="数据与备份"
          description="所有数据都保存在浏览器 localStorage 中。换设备前记得导出一份。"
        >
          <div className="data-stats">
            <div>
              <strong>{apps.length}</strong>
              <span>应用</span>
            </div>
            <div>
              <strong>{courses.length}</strong>
              <span>课程</span>
            </div>
            <div>
              <strong>{openTodos}</strong>
              <span>未完成待办</span>
            </div>
            <div>
              <strong>{pendingVideos}</strong>
              <span>待看视频</span>
            </div>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn btn-secondary" onClick={() => downloadBackup()}>
              <Download size={14} strokeWidth={1.8} />
              导出备份
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={14} strokeWidth={1.8} />
              导入备份
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => void handleImport(event)}
            />
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleReset}
              onBlur={() => setResetConfirm(false)}
            >
              <RotateCcw size={14} strokeWidth={1.8} />
              {resetConfirm ? '再点一次恢复示例' : '恢复示例数据'}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleClear}
              onBlur={() => setClearConfirm(false)}
            >
              <Trash2 size={14} strokeWidth={1.8} />
              {clearConfirm ? '再点一次清空内容' : '清空所有内容'}
            </button>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Laptop size={16} strokeWidth={1.7} />}
          title="桌面与安装"
          description="网页版可以安装为桌面应用；需要启动本地软件时，使用 Electron 桌面壳。"
        >
          <div className="settings-row">
            <div className="settings-row-copy">
              <span className="settings-row-title">
                {desktop ? '桌面壳已连接' : standalone ? '已作为应用运行' : '浏览器运行中'}
              </span>
              <span className="settings-row-desc">
                {desktop
                  ? '本地软件快捷方式可以直接启动。'
                  : standalone
                    ? '数据保存在此应用的本地存储中。'
                    : '安装后可获得独立窗口和更完整的桌面体验。'}
              </span>
            </div>
            {installPrompt && !desktop ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleInstall()}>
                安装到桌面
              </button>
            ) : (
              <span className="status-chip">
                <ShieldCheck size={12} strokeWidth={1.8} />
                {desktop || standalone ? '已就绪' : '本地优先'}
              </span>
            )}
          </div>
          <div className="settings-inline-note">
            <Laptop size={13} strokeWidth={1.7} />
            <span>
              桌面壳：<code>npm run desktop:install</code> 后运行{' '}
              <code>npm run desktop:build</code>。
            </span>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Keyboard size={16} strokeWidth={1.7} />}
          title="快捷键与关于"
          description="一隅 · v0.3.1。用 React + Vite 构建，所有功能都在本地运行。"
        >
          <div className="shortcut-list">
            <div>
              <span>打开快速搜索</span>
              <span className="kbd">Ctrl</span>
              <span className="kbd">K</span>
            </div>
            <div>
              <span>关闭弹窗 / 搜索</span>
              <span className="kbd">Esc</span>
            </div>
            <div>
              <span>保存待办</span>
              <span className="kbd">↵</span>
            </div>
          </div>
          <div className="settings-inline-note">
            <Check size={13} strokeWidth={2} />
            <span>数据、主题与组件顺序都保存在当前浏览器，不需要登录。</span>
          </div>
        </SettingsSection>
      </div>

      <TimetableSettingsDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} />
      <WallpaperPositionDialog
        open={positioning !== null}
        image={positioning?.image ?? ''}
        initialX={positioning?.x ?? 50}
        initialY={positioning?.y ?? 50}
        initialScale={positioning?.scale ?? 100}
        scope={settings.backgroundScope}
        onCancel={() => setPositioning(null)}
        onConfirm={handleConfirmPosition}
      />
    </div>
  )
}
