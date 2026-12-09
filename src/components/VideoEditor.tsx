import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { Video, VideoPlatform, VideoStatus } from '../core/types'
import { detectPlatform, normalizeUrl, uid } from '../core/utils'
import { createSeedData } from '../data/seed'
import { Modal } from './Modal'

interface VideoEditorProps {
  open: boolean
  video: Video | null
  onClose: () => void
}

interface FormState {
  title: string
  url: string
  platform: VideoPlatform
  duration: string
  status: VideoStatus
  note: string
}

const EMPTY: FormState = {
  title: '',
  url: '',
  platform: 'other',
  duration: '',
  status: 'later',
  note: '',
}

const PLATFORM_LABEL: Record<VideoPlatform, string> = {
  bilibili: '哔哩哔哩',
  youtube: 'YouTube',
  other: '其他平台',
}

export function VideoEditor({ open, video, onClose }: VideoEditorProps) {
  const [, setVideos] = useStoredState<Video[]>(STORE_KEYS.videos, createSeedData().videos)
  const [form, setForm] = useState<FormState>(EMPTY)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setConfirmDelete(false)
    if (video) {
      setForm({
        title: video.title,
        url: video.url,
        platform: video.platform,
        duration: video.duration,
        status: video.status,
        note: video.note,
      })
    } else {
      setForm({ ...EMPTY })
    }
  }, [open, video])

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const handleUrlChange = (url: string) => {
    setForm((current) => {
      const platform = detectPlatform(url)
      return {
        ...current,
        url,
        platform: url.trim() && platform !== 'other' ? platform : current.platform,
      }
    })
  }

  const handleSubmit = () => {
    const title = form.title.trim()
    const url = form.url.trim()
    if (!title) {
      setError('给这个视频一个便于回忆的标题。')
      return
    }
    if (!url) {
      setError('请粘贴视频链接。')
      return
    }
    const next: Video = {
      id: video?.id ?? uid('video'),
      title,
      url: normalizeUrl(url),
      platform: form.platform,
      duration: form.duration.trim(),
      status: form.status,
      note: form.note.trim(),
      cover:
        video?.cover && normalizeUrl(url) === normalizeUrl(video.url) ? video.cover : undefined,
      createdAt: video?.createdAt ?? new Date().toISOString(),
    }
    if (video) {
      setVideos((current) => current.map((item) => (item.id === video.id ? next : item)))
      toast('视频已更新')
    } else {
      setVideos((current) => [next, ...current])
      toast('已加入稍后看')
    }
    onClose()
  }

  const handleDelete = () => {
    if (!video) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setVideos((current) => current.filter((item) => item.id !== video.id))
    toast('视频已移除')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={video ? '编辑视频' : '添加到稍后看'}
      subtitle="先把想看的东西收好，等有整块时间再打开。"
      footerSpread={Boolean(video)}
      footer={
        <>
          {video ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleDelete}
              onBlur={() => setConfirmDelete(false)}
            >
              <Trash2 size={14} strokeWidth={1.8} />
              {confirmDelete ? '再点一次确认删除' : '删除'}
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSubmit}>
              {video ? '保存修改' : '加入列表'}
            </button>
          </div>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 17 }}>
        <div className="field">
          <label className="field-label" htmlFor="video-url">
            视频链接
          </label>
          <input
            id="video-url"
            className="input"
            data-autofocus
            value={form.url}
            onChange={(event) => handleUrlChange(event.target.value)}
            placeholder="https://www.bilibili.com/video/..."
            spellCheck={false}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="video-title">
            标题
          </label>
          <input
            id="video-title"
            className="input"
            value={form.title}
            onChange={(event) => setField('title', event.target.value)}
            placeholder="想记住的标题或一句话概括"
            maxLength={100}
          />
        </div>

        <div className="form-grid">
          <div className="field">
            <label className="field-label" htmlFor="video-platform">
              平台
            </label>
            <select
              id="video-platform"
              className="select"
              value={form.platform}
              onChange={(event) => setField('platform', event.target.value as VideoPlatform)}
            >
              {Object.entries(PLATFORM_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="video-duration">
              时长
              <span className="field-hint">可选</span>
            </label>
            <input
              id="video-duration"
              className="input"
              value={form.duration}
              onChange={(event) => setField('duration', event.target.value)}
              placeholder="18:24"
              maxLength={16}
            />
          </div>
          <div className="field span-2">
            <span className="field-label">状态</span>
            <div className="segmented" style={{ width: 'fit-content' }}>
              <button
                type="button"
                data-active={form.status === 'later'}
                onClick={() => setField('status', 'later')}
              >
                待看
              </button>
              <button
                type="button"
                data-active={form.status === 'watching'}
                onClick={() => setField('status', 'watching')}
              >
                在看
              </button>
              <button
                type="button"
                data-active={form.status === 'done'}
                onClick={() => setField('status', 'done')}
              >
                已看
              </button>
            </div>
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="video-note">
            备注
            <span className="field-hint">可选</span>
          </label>
          <textarea
            id="video-note"
            className="textarea"
            value={form.note}
            onChange={(event) => setField('note', event.target.value)}
            placeholder="为什么想看，或者看到了哪里…"
            maxLength={300}
          />
        </div>

        {error ? <p className="form-error">{error}</p> : null}
      </div>
    </Modal>
  )
}
