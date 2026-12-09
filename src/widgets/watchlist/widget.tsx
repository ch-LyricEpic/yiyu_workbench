import { ArrowRight, Check, Clapperboard, Play } from 'lucide-react'
import { openExternalUrl } from '../../core/desktop'
import { STORE_KEYS, useStoredState } from '../../core/storage'
import type { Video, WidgetDefinition, WidgetProps } from '../../core/types'
import { createSeedData } from '../../data/seed'

const PLATFORM_LABEL: Record<Video['platform'], string> = {
  bilibili: 'B',
  youtube: 'YT',
  other: '↗',
}

function WatchlistWidget({ onNavigate }: WidgetProps) {
  const [videos, setVideos] = useStoredState<Video[]>(STORE_KEYS.videos, createSeedData().videos)
  const pending = videos
    .filter((video) => video.status !== 'done')
    .slice()
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'watching' ? -1 : 1
      return b.createdAt.localeCompare(a.createdAt)
    })

  const markDone = (video: Video) => {
    setVideos((current) =>
      current.map((item) =>
        item.id === video.id
          ? { ...item, status: item.status === 'done' ? 'later' : 'done' }
          : item,
      ),
    )
  }

  return (
    <>
      <div className="widget-meta-row">
        <span>{pending.length} 个待看</span>
        <span>{videos.filter((video) => video.status === 'done').length} 个已看</span>
      </div>

      {pending.length === 0 ? (
        <div className="widget-empty">
          <Clapperboard size={22} strokeWidth={1.6} />
          <div>
            <div style={{ color: 'var(--label-secondary)', fontWeight: 500 }}>列表清空了</div>
            <div style={{ marginTop: 4 }}>遇到想看的，先丢进来。</div>
          </div>
        </div>
      ) : (
        <ul className="video-widget-list">
          {pending.slice(0, 4).map((video) => (
            <li className="video-widget-row" key={video.id}>
              <button
                type="button"
                className="video-platform"
                data-platform={video.platform}
                aria-label={`打开 ${video.title}`}
                onClick={() => void openExternalUrl(video.url)}
              >
                <Play size={11} strokeWidth={2.2} fill="currentColor" />
              </button>
              <button
                type="button"
                className="video-widget-main"
                onClick={() => void openExternalUrl(video.url)}
              >
                <span className="video-widget-title">{video.title}</span>
                <span className="video-widget-meta">
                  {PLATFORM_LABEL[video.platform]}
                  {video.duration ? ` · ${video.duration}` : ''}
                  {video.status === 'watching' ? ' · 在看' : ''}
                </span>
              </button>
              <button
                type="button"
                className="video-done-btn"
                onClick={() => markDone(video)}
                aria-label={`标记 ${video.title} 为已看`}
                title="标记为已看"
              >
                <Check size={12} strokeWidth={2.2} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="widget-footer-row">
        <button type="button" className="widget-quiet-button" onClick={() => onNavigate('/watch?new=1')}>
          添加视频
        </button>
        <button type="button" className="widget-quiet-button" onClick={() => onNavigate('/watch')}>
          查看全部
          <ArrowRight size={12} strokeWidth={1.8} />
        </button>
      </div>
    </>
  )
}

export const definition: WidgetDefinition = {
  id: 'watchlist',
  title: '稍后看',
  description: '收藏想看的视频，留到合适的时候',
  icon: Clapperboard,
  defaultSpan: 3,
  component: WatchlistWidget,
}
