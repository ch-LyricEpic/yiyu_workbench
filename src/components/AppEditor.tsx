import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { FolderOpen, ImageOff, Pin, RefreshCw, Trash2, Upload } from 'lucide-react'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { createSeedData } from '../data/seed'
import { getApplicationIcon, isDesktop, pickApplication } from '../core/desktop'
import { fetchWebsiteIcon } from '../core/icons'
import { prepareAppIcon, prepareIconSource } from '../core/image'
import { toast } from '../core/toast'
import type { AppKind, AppLink, Tone } from '../core/types'
import { initials, normalizeUrl, safeHostname } from '../core/utils'
import { AppIcon, TONE_HEX } from './AppIcon'
import { Modal } from './Modal'

const TONES: Tone[] = ['blue', 'violet', 'teal', 'amber', 'rose', 'green', 'neutral']

interface AppEditorProps {
  open: boolean
  app?: AppLink | null
  onClose: () => void
  onSaved?: () => void
}

interface FormState {
  name: string
  description: string
  target: string
  kind: AppKind
  category: string
  icon: string
  iconImage: string
  tone: Tone
  pinned: boolean
}

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  target: '',
  kind: 'web',
  category: '工具',
  icon: '',
  iconImage: '',
  tone: 'blue',
  pinned: true,
}

export function AppEditor({ open, app, onClose, onSaved }: AppEditorProps) {
  const [apps, setApps] = useStoredState<AppLink[]>(STORE_KEYS.apps, createSeedData().apps)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [iconBusy, setIconBusy] = useState(false)
  const [iconCleared, setIconCleared] = useState(false)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const closeRef = useRef({ saving, onClose })

  useEffect(() => {
    closeRef.current = { saving, onClose }
  }, [saving, onClose])

  useEffect(() => {
    if (!open) return
    setError('')
    setConfirmDelete(false)
    setIconBusy(false)
    setSaving(false)
    setIconCleared(false)
    if (app) {
      setForm({
        name: app.name,
        description: app.description,
        target: app.target,
        kind: app.kind,
        category: app.category,
        icon: app.icon,
        iconImage: app.iconImage ?? '',
        tone: app.tone,
        pinned: app.pinned,
      })
    } else {
      setForm({ ...EMPTY_FORM })
    }
  }, [open, app])

  useEffect(() => {
    if (!confirmDelete) return
    const timer = window.setTimeout(() => setConfirmDelete(false), 5000)
    return () => window.clearTimeout(timer)
  }, [confirmDelete])

  const categories = Array.from(new Set(apps.map((item) => item.category).filter(Boolean))).sort(
    (a, b) => a.localeCompare(b, 'zh-CN'),
  )

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const resolveIcon = async (): Promise<string> => {
    const target = form.target.trim()
    if (!target) return ''

    try {
      if (form.kind === 'web') {
        const url = normalizeUrl(target)
        if (!/^https?:\/\//i.test(url)) return ''
        const source = await fetchWebsiteIcon(url)
        return source ? await prepareIconSource(source) : ''
      }
      if (form.kind === 'app' && isDesktop()) {
        const source = await getApplicationIcon(target)
        return source ? await prepareIconSource(source) : ''
      }
    } catch {
      return ''
    }
    return ''
  }

  const handleAutoIcon = async () => {
    if (iconBusy) return
    if (!form.target.trim()) {
      setError(form.kind === 'web' ? '先填写网址。' : '先填写应用路径。')
      return
    }

    setIconBusy(true)
    setError('')
    try {
      const image = await resolveIcon()
      if (image) {
        setForm((current) => ({ ...current, iconImage: image }))
        setIconCleared(false)
        toast('图标已更新')
        return
      }
      toast(
        form.kind === 'web'
          ? '没有找到网站图标，可以手动上传'
          : isDesktop()
            ? '无法提取这个应用的图标'
            : '提取应用图标需要在桌面端运行',
        'info',
      )
    } finally {
      setIconBusy(false)
    }
  }

  const handleIconFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setIconBusy(true)
    setError('')
    try {
      const image = await prepareAppIcon(file)
      setForm((current) => ({ ...current, iconImage: image }))
      setIconCleared(false)
      toast('图标已更新')
    } catch (error) {
      toast(error instanceof Error ? error.message : '图片处理失败，请换一张试试。', 'info')
    } finally {
      setIconBusy(false)
    }
  }

  const handleRemoveIcon = () => {
    setForm((current) => ({ ...current, iconImage: '' }))
    setIconCleared(true)
  }

  const handleSubmit = async () => {
    if (saving) return

    const name = form.name.trim()
    const target = form.target.trim()
    if (!name) {
      setError('先给这个应用起个名字。')
      return
    }
    if (!target) {
      setError(form.kind === 'web' ? '请填写要打开的网址。' : '请填写应用路径或协议链接。')
      return
    }

    const normalizedTarget = form.kind === 'web' ? normalizeUrl(target) : target
    setSaving(true)

    try {
      let iconImage = form.iconImage.trim()
      if (!iconImage && !iconCleared && !app) {
        setIconBusy(true)
        try {
          iconImage = await resolveIcon()
        } finally {
          setIconBusy(false)
        }
      }
      const icon = form.icon.trim() || initials(name)

      if (app) {
        setApps((current) =>
          current.map((item) =>
            item.id === app.id
              ? {
                  ...item,
                  name,
                  description: form.description.trim(),
                  target: normalizedTarget,
                  kind: form.kind,
                  category: form.category.trim() || '工具',
                  icon,
                  iconImage: iconImage || undefined,
                  tone: form.tone,
                  pinned: form.pinned,
                }
              : item,
          ),
        )
        toast('应用已更新')
      } else {
        const next: AppLink = {
          id: `app-${Date.now().toString(36)}`,
          name,
          description: form.description.trim(),
          target: normalizedTarget,
          kind: form.kind,
          category: form.category.trim() || '工具',
          icon,
          ...(iconImage ? { iconImage } : {}),
          tone: form.tone,
          pinned: form.pinned,
          createdAt: new Date().toISOString(),
        }
        setApps((current) => [...current, next])
        toast('应用已添加')
      }
      onSaved?.()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const handlePickApplication = async () => {
    const path = await pickApplication()
    if (!path) return

    const fileName = path.split(/[\\/]/).pop() ?? ''
    const cleanName = fileName.replace(/\.(exe|lnk|app)$/i, '')

    let image = ''
    setIconBusy(true)
    try {
      const source = await getApplicationIcon(path)
      if (source) image = await prepareIconSource(source)
    } finally {
      setIconBusy(false)
    }

    setForm((current) => ({
      ...current,
      target: path,
      name: current.name.trim() || cleanName,
      icon: current.icon || initials(cleanName),
      iconImage: image || current.iconImage,
    }))
    if (image) {
      setIconCleared(false)
      toast('已提取应用图标')
    } else {
      toast('没有提取到图标，可以点「上传图片」手动替换。', 'info')
    }
  }

  const handleDelete = () => {
    if (!app) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setApps((current) => current.filter((item) => item.id !== app.id))
    toast('应用已删除')
    onClose()
  }

  const previewIcon = form.icon.trim() || initials(form.name || '新')
  const hostname = form.kind === 'web' && form.target ? safeHostname(form.target) : ''
  const requestClose = useCallback(() => {
    if (!closeRef.current.saving) closeRef.current.onClose()
  }, [])
  const iconHint =
    form.kind === 'web'
      ? app
        ? '可以点「自动获取」重新抓取网站 favicon，或上传图片替换。'
        : '保存时会自动尝试获取网站 favicon；也可以上传图片替换。'
      : isDesktop()
        ? app
          ? '可以点「自动获取」重新提取本地应用图标，或上传图片替换。'
          : '选择或保存本地应用时会自动提取图标；也可以上传图片替换。'
        : '上传图片作为图标；提取本地应用图标需要在桌面端运行。'

  return (
    <Modal
      open={open}
      onClose={requestClose}
      title={app ? '编辑应用' : '添加应用'}
      subtitle="把每天都会打开的东西，放在顺手的位置。"
      footerSpread={Boolean(app)}
      footer={
        <>
          {app ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleDelete}
              disabled={saving || iconBusy}
            >
              <Trash2 size={14} strokeWidth={1.8} />
              {confirmDelete ? '再点一次确认删除' : '删除'}
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              取消
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleSubmit()}
              disabled={saving || iconBusy}
            >
              {saving ? '保存中…' : app ? '保存修改' : '添加到工作台'}
            </button>
          </div>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="form-grid">
          <div className="field span-2">
            <label className="field-label" htmlFor="app-name">
              名称
            </label>
            <input
              id="app-name"
              className="input"
              data-autofocus
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              placeholder="例如：DeepSeek"
              maxLength={28}
            />
          </div>

          <div className="field span-2">
            <span className="field-label">打开方式</span>
            <div className="segmented" style={{ width: 'fit-content' }}>
              <button
                type="button"
                data-active={form.kind === 'web'}
                onClick={() => setField('kind', 'web')}
              >
                网页链接
              </button>
              <button
                type="button"
                data-active={form.kind === 'app'}
                onClick={() => setField('kind', 'app')}
              >
                本地软件
              </button>
            </div>
          </div>

          <div className="field span-2">
            <label className="field-label" htmlFor="app-target">
              {form.kind === 'web' ? '网址' : '应用路径 / 协议'}
              {hostname ? <span className="field-hint">{hostname}</span> : null}
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="app-target"
                className="input"
                value={form.target}
                onChange={(event) => setField('target', event.target.value)}
                placeholder={
                  form.kind === 'web' ? 'https://example.com' : 'C:\\Program Files\\App\\App.exe'
                }
                spellCheck={false}
              />
              {form.kind === 'app' ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handlePickApplication()}
                  disabled={iconBusy}
                  title={isDesktop() ? '选择本地应用' : '仅桌面端可用'}
                >
                  <FolderOpen size={14} strokeWidth={1.8} />
                  选择
                </button>
              ) : null}
            </div>
            <span className="field-hint">
              {form.kind === 'web'
                ? '保存时会自动补全 https://。'
                : isDesktop()
                  ? '支持 .exe、.lnk，或 steam:// 等协议链接。'
                  : '网页版无法启动本地软件；安装桌面端后即可直接打开。也可以填写协议链接。'}
            </span>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="app-description">
              一句话说明
              <span className="field-hint">可选</span>
            </label>
            <input
              id="app-description"
              className="input"
              value={form.description}
              onChange={(event) => setField('description', event.target.value)}
              placeholder="它用来做什么"
              maxLength={40}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="app-category">
              分类
            </label>
            <input
              id="app-category"
              className="input"
              list="app-categories"
              value={form.category}
              onChange={(event) => setField('category', event.target.value)}
              placeholder="工具"
              maxLength={16}
            />
            <datalist id="app-categories">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </div>

          <div className="field span-2">
            <span className="field-label">图标</span>
            <div className="app-icon-editor">
              <AppIcon icon={previewIcon} image={form.iconImage} tone={form.tone} size={44} />
              <div className="app-icon-editor-body">
                <div className="app-icon-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => fileRef.current?.click()}
                    disabled={iconBusy}
                  >
                    <Upload size={13} strokeWidth={1.8} />
                    上传图片
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void handleAutoIcon()}
                    disabled={iconBusy || !form.target.trim()}
                  >
                    <RefreshCw
                      size={13}
                      strokeWidth={1.8}
                      className={iconBusy ? 'spin' : undefined}
                    />
                    {iconBusy ? '获取中…' : '自动获取'}
                  </button>
                  {form.iconImage ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleRemoveIcon}
                    >
                      <ImageOff size={13} strokeWidth={1.8} />
                      移除图片
                    </button>
                  ) : null}
                </div>
                <span className="field-hint">{iconHint}</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,.ico"
                hidden
                onChange={(event) => void handleIconFile(event)}
              />
            </div>
            <div className="app-icon-fallback">
              <label className="field-label" htmlFor="app-icon-char">
                图标字符
              </label>
              <input
                id="app-icon-char"
                className="input"
                value={form.icon}
                onChange={(event) => setField('icon', event.target.value)}
                placeholder={initials(form.name || '新')}
                maxLength={4}
              />
              <span className="field-hint">没有图片时显示；留空自动使用名称首字母。</span>
            </div>
          </div>

          <div className="field span-2">
            <span className="field-label">颜色</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, paddingTop: 4 }}>
              {TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  aria-label={`颜色 ${tone}`}
                  aria-pressed={form.tone === tone}
                  onClick={() => setField('tone', tone)}
                  style={{
                    width: 24,
                    height: 24,
                    border: '0.5px solid var(--border-l2)',
                    borderRadius: 7,
                    background: TONE_HEX[tone],
                    boxShadow:
                      form.tone === tone
                        ? '0 0 0 2px var(--bg-card), 0 0 0 3.5px ' + TONE_HEX[tone]
                        : 'none',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
            <span className="field-hint">用于图标底色和字符图标。</span>
          </div>
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            paddingTop: 2,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Pin size={14} strokeWidth={1.8} style={{ color: 'var(--label-tertiary)' }} />
            <span>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 500 }}>固定到总览</span>
              <span style={{ display: 'block', fontSize: 11.5, color: 'var(--label-caption)' }}>
                常用应用会出现在首页启动器里
              </span>
            </span>
          </span>
          <span className="switch">
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(event) => setField('pinned', event.target.checked)}
              aria-label="固定到总览"
            />
            <span className="switch-track" />
          </span>
        </label>

        {error ? <p className="form-error">{error}</p> : null}
      </div>
    </Modal>
  )
}
