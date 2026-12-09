import { useEffect, useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import type { AppFolder, AppLink } from '../core/types'
import { AppIcon } from './AppIcon'
import { Modal } from './Modal'

interface AppFolderDialogProps {
  open: boolean
  folder: AppFolder | null
  apps: AppLink[]
  onClose: () => void
  onSave: (name: string, appIds: string[]) => void
  onDelete?: () => void
}

export function AppFolderDialog({
  open,
  folder,
  apps,
  onClose,
  onSave,
  onDelete,
}: AppFolderDialogProps) {
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName(folder?.name ?? '新建文件夹')
    setSelected(folder ? folder.appIds.filter((id) => apps.some((app) => app.id === id)) : [])
    setError('')
  }, [open, folder, apps])

  const toggleApp = (id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
    if (error) setError('')
  }

  const handleSave = () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('给文件夹起个名字。')
      return
    }
    if (selected.length === 0) {
      setError('至少选择一个应用。')
      return
    }
    onSave(trimmed, selected)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={folder ? '整理文件夹' : '新建文件夹'}
      subtitle="把常用应用收进一个文件夹，首页会更清爽。"
      size="md"
      footerSpread
      footer={
        <>
          {folder && onDelete ? (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              <Trash2 size={14} strokeWidth={1.8} />
              解散文件夹
            </button>
          ) : (
            <span />
          )}
          <div className="folder-dialog-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              {folder ? '保存文件夹' : '创建文件夹'}
            </button>
          </div>
        </>
      }
    >
      <div className="folder-dialog">
        <div className="field">
          <label className="field-label" htmlFor="app-folder-name">
            文件夹名称
          </label>
          <input
            id="app-folder-name"
            className="input"
            data-autofocus
            value={name}
            maxLength={40}
            onChange={(event) => {
              setName(event.target.value)
              if (error) setError('')
            }}
            placeholder="例如：学习、设计、影音"
          />
        </div>

        <div className="folder-dialog-head">
          <span className="field-label">文件夹里的应用</span>
          <span className="folder-dialog-count">已选 {selected.length} 个</span>
        </div>

        <div className="folder-app-list">
          {apps.map((app) => {
            const checked = selected.includes(app.id)
            return (
              <button
                type="button"
                className="folder-app-option"
                data-selected={checked}
                key={app.id}
                aria-pressed={checked}
                onClick={() => toggleApp(app.id)}
              >
                <AppIcon icon={app.icon} image={app.iconImage} tone={app.tone} size={30} />
                <span className="folder-app-copy">
                  <span className="folder-app-name">{app.name}</span>
                  <span className="folder-app-desc">
                    {app.category}
                    {app.kind === 'web' ? ' · 网页' : ' · 本地应用'}
                  </span>
                </span>
                <span className="folder-app-check">
                  {checked ? <Check size={12} strokeWidth={2.2} /> : null}
                </span>
              </button>
            )
          })}
        </div>

        {error ? <p className="form-error">{error}</p> : null}
        <p className="field-hint">
          应用只会出现在一个文件夹里；保存时会自动从其他文件夹移出。
        </p>
      </div>
    </Modal>
  )
}
