import { useMemo, useState } from 'react'
import {
  Check,
  Clapperboard,
  DownloadCloud,
  MoreHorizontal,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { BilibiliImportDialog } from '../components/BilibiliImportDialog'
import { PageHeader } from '../components/PageHeader'
import { VideoEditor } from '../components/VideoEditor'
import { openExternalUrl } from '../core/desktop'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { BilibiliWatchLaterItem, Video, VideoStatus } from '../core/types'
import { uid } from '../core/utils'
import { createSeedData } from '../data/seed'

type Filter = 'all' | VideoStatus

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'later', label: '待看' },
  { value: 'watching', label: '在看' },
  { value: 'done', label: '已看' },
]

const PLATFORM_MARK: Record<Video['platform'], string> = {
  bilibili: 'B',
  youtube: '▶',
  other: '↗',
}

const PLATFORM_LABEL: Record<Video['platform'], string> = {
  bilibili: '哔哩哔哩',
  youtube: 'YouTube',
  other: '其他',
}

const STATUS_LABEL: Record<VideoStatus, string> = {
  later: '待看',
  watching: '在看',
  done: '已看',
}

export function WatchPage() {
  const [videos, setVideos] = useStoredState<Video[]>(STORE_KEYS.videos, createSeedData().videos)
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Video | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const queryNew = params.get('new') === '1'
  const canImport = Boolean(window.yiyuDesktop?.fetchBilibiliWatchLater)
  const counts = useMemo(
    () => ({
      later: videos.filter((video) => video.status === 'later').length,
      watching: videos.filter((video) => video.status === 'watching').length,
      done: videos.filter((video) => video.status === 'done').length,
    }),
    [videos],
  )

  const filtered = useMemo(
    () =>
      videos
        .filter((video) => filter === 'all' || video.status === filter)
        .slice()
        .sort((a, b) => {
          if (a.status !== b.status) {
            const order: Record<VideoStatus, number> = { watching: 0, later: 1, done: 2 }
            return order[a.status] - order[b.status]
          }
          return b.createdAt.localeCompare(a.createdAt)
        }),
    [videos, filter],
  )

  const closeEditor = () => {
    setEditing(null)
    if (params.has('new')) {
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
  }

  const openNew = () => {
    setEditing(null)
    const next = new URLSearchParams(params)
    next.set('new', '1')
    setParams(next, { replace: true })
  }

  const openEdit = (video: Video) => {
    setEditing(video)
    if (params.has('new')) {
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
  }

  const setStatus = (video: Video, status: VideoStatus) => {
    setVideos((current) =>
      current.map((item) => (item.id === video.id ? { ...item, status } : item)),
    )
  }

  const handleBilibiliImport = (items: BilibiliWatchLaterItem[]) => {
    const existing = new Map(videos.map((video) => [video.url.split('?')[0], video]))
    const additions: Video[] = []
    const coverUpdates = new Map<string, string>()
    for (const item of items) {
      const key = item.url.split('?')[0]
      const current = existing.get(key)
      if (current) {
        if (item.cover && !current.cover) coverUpdates.set(current.id, item.cover)
        continue
      }
      const added: Video = {
        id: uid('video'),
        title: item.title || '未命名视频',
        url: item.url,
        platform: 'bilibili',
        duration: item.duration,
        status: 'later',
        note: item.owner ? `UP主：${item.owner}` : '',
        cover: item.cover,
        createdAt: new Date().toISOString(),
      }
      existing.set(key, added)
      additions.push(added)    }
    if (additions.length > 0 || coverUpdates.size > 0) {
      setVideos((current) => {
        const next = current.map((video) => {
          const cover = coverUpdates.get(video.id)
          return cover ? { ...video, cover } : video
        })
        return additions.length > 0 ? [...additions, ...next] : next
      })
      if (additions.length > 0 && coverUpdates.size > 0) {
        toast(`已导入 ${additions.length} 个视频，补全 ${coverUpdates.size} 个封面`)
      } else if (additions.length > 0) {
        toast(`已导入 ${additions.length} 个稍后再看视频`)
      } else {
        toast(`已补全 ${coverUpdates.size} 个视频封面`)
      }
    } else {
      toast('没有新的稍后再看视频', 'info')
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Watch Later"
        title="稍后看"
        subtitle={`${counts.later} 个待看 · ${counts.watching} 个在看 · ${counts.done} 个已看。把想看的留到合适的时候。`}
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setImportOpen(true)}
              disabled={!canImport}
              title={canImport ? undefined : '导入 B 站稍后再看需要桌面版'}
            >
              <DownloadCloud size={14} strokeWidth={1.8} />
              导入 B 站
            </button>
            <button type="button" className="btn btn-primary" onClick={openNew}>
              <Plus size={14} strokeWidth={2} />
              添加视频
            </button>
          </>
        }
      />

      <div className="list-filter-row">
        <div className="list-filters" role="group" aria-label="筛选视频">
          {FILTERS.map((item) => (
            <button
              type="button"
              key={item.value}
              className="chip"
              data-active={filter === item.value}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
              {item.value !== 'all' ? ` ${counts[item.value as VideoStatus]}` : ''}
            </button>
          ))}
        </div>
        <span className="list-filter-count">{filtered.length} 个视频</span>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <Clapperboard size={18} strokeWidth={1.7} />
            </div>
            <div className="empty-state-title">
              {videos.length === 0 ? '稍后看还是空的' : '这个筛选下没有视频'}
            </div>
            <div className="empty-state-desc">
              {videos.length === 0
                ? '把 B 站、YouTube 的链接先收进来，等有空再看。'
                : '换一个筛选，或添加新的视频。'}
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={openNew}>
              <Plus size={13} strokeWidth={2} />
              添加视频
            </button>
          </div>
        </div>
      ) : (
        <div className="video-list">
          {filtered.map((video) => (
            <article className="video-card" data-status={video.status} key={video.id}>
              <button
                type="button"
                className="video-thumb"
                data-platform={video.platform}
                data-cover={video.cover ? 'true' : undefined}
                onClick={() => void openExternalUrl(video.url)}
                aria-label={`打开 ${video.title}`}
              >
                {video.cover ? (
                  <img
                    className="video-thumb-cover"
                    src={video.cover}
                    alt=""
                    loading="lazy"
                    draggable={false}
                  />
                ) : (
                  <span className="video-thumb-mark">{PLATFORM_MARK[video.platform]}</span>
                )}
                <span className="video-thumb-play">
                  <Play size={13} strokeWidth={2.2} fill="currentColor" />
                </span>
              </button>

              <div className="video-card-body">
                <button
                  type="button"
                  className="video-card-title"
                  onClick={() => void openExternalUrl(video.url)}
                >
                  {video.title}
                </button>
                {video.note ? <p className="video-card-note">{video.note}</p> : null}
                <div className="video-card-meta">
                  <span>{PLATFORM_LABEL[video.platform]}</span>
                  {video.duration ? <span>{video.duration}</span> : null}
                  <span className="video-status-pill" data-status={video.status}>
                    {STATUS_LABEL[video.status]}
                  </span>
                </div>
              </div>

              <div className="video-card-actions">
                {video.status !== 'done' ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm video-done-action"
                    onClick={() => setStatus(video, 'done')}
                  >
                    <Check size={13} strokeWidth={2} />
                    标记已看
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm video-done-action"
                    onClick={() => setStatus(video, 'later')}
                  >
                    <RotateCcw size={13} strokeWidth={1.8} />
                    再看
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={() => openEdit(video)}
                  aria-label={`编辑 ${video.title}`}
                >
                  <MoreHorizontal size={15} strokeWidth={1.9} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <VideoEditor open={queryNew || editing !== null} video={editing} onClose={closeEditor} />
      <BilibiliImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleBilibiliImport}
      />
    </div>
  )
}
