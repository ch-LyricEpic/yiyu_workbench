import { useEffect, useMemo, useRef, useState } from 'react'
import { AppWindow, ArrowUpRight, MoreHorizontal, Pin, Plus, Search, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { AppEditor } from '../components/AppEditor'
import { AppIcon } from '../components/AppIcon'
import { PageHeader } from '../components/PageHeader'
import { openAppLink } from '../core/desktop'
import { STORE_KEYS, useStoredState } from '../core/storage'
import type { AppLink } from '../core/types'
import { safeHostname } from '../core/utils'
import { createSeedData } from '../data/seed'

export function AppsPage() {
  const [apps] = useStoredState<AppLink[]>(STORE_KEYS.apps, createSeedData().apps)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('全部')
  const [editing, setEditing] = useState<AppLink | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const openFromQuery = params.get('new') === '1'

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      event.preventDefault()
      searchRef.current?.focus()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  const categories = useMemo(() => {
    const preferred = ['AI', '开发', '学习', '设计', '影音', '工具', '生活']
    const values = Array.from(new Set(apps.map((app) => app.category).filter(Boolean)))
    values.sort((a, b) => {
      const aIndex = preferred.indexOf(a)
      const bIndex = preferred.indexOf(b)
      const aRank = aIndex === -1 ? preferred.length : aIndex
      const bRank = bIndex === -1 ? preferred.length : bIndex
      if (aRank !== bRank) return aRank - bRank
      return a.localeCompare(b, 'zh-CN')
    })
    return ['全部', ...values]
  }, [apps])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return apps
      .filter((app) => (category === '全部' ? true : app.category === category))
      .filter((app) => {
        if (!term) return true
        return `${app.name} ${app.description} ${app.category} ${app.target}`
          .toLowerCase()
          .includes(term)
      })
      .slice()
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return a.name.localeCompare(b.name, 'zh-CN')
      })
  }, [apps, category, query])

  const closeEditor = () => {
    setEditing(null)
    if (params.has('new')) {
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
  }

  const openEditor = (app: AppLink | null) => {
    setEditing(app)
    if (!app) {
      const next = new URLSearchParams(params)
      next.set('new', '1')
      setParams(next, { replace: true })
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Library"
        title="应用库"
        subtitle={`${apps.length} 个入口，把常用的网站和软件收在一处。`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => openEditor(null)}>
            <Plus size={14} strokeWidth={2} />
            添加应用
          </button>
        }
      />

      <div className="library-toolbar">
        <div className="library-search">
          <Search size={15} strokeWidth={1.8} />
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索名称、说明或网址…"
            aria-label="搜索应用"
          />
          {query ? (
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => setQuery('')}>
              <X size={13} strokeWidth={1.8} />
            </button>
          ) : (
            <span className="kbd">/</span>
          )}
        </div>
        <div className="library-filters" role="group" aria-label="按分类筛选">
          {categories.map((item) => (
            <button
              type="button"
              key={item}
              className="chip"
              data-active={category === item}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="library-empty card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <AppWindow size={18} strokeWidth={1.7} />
            </div>
            <div className="empty-state-title">
              {apps.length === 0 ? '应用库还是空的' : '没有匹配的应用'}
            </div>
            <div className="empty-state-desc">
              {apps.length === 0
                ? '从一个每天都会打开的网站开始。'
                : '换一个关键词，或切换到「全部」。'}
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditor(null)}>
              <Plus size={13} strokeWidth={2} />
              添加第一个应用
            </button>
          </div>
        </div>
      ) : (
        <div className="library-grid">
          {filtered.map((app) => {
            const host = app.kind === 'web' ? safeHostname(app.target) : '本地应用'
            return (
              <div className="library-card" key={app.id}>
                <button
                  type="button"
                  className="library-card-open"
                  onClick={() => void openAppLink(app)}
                >
                  <span className="library-card-top">
                    <AppIcon icon={app.icon} image={app.iconImage} tone={app.tone} size={40} />
                    {app.pinned ? (
                      <span className="pin-badge" title="已固定到总览">
                        <Pin size={11} strokeWidth={2} />
                      </span>
                    ) : null}
                  </span>
                  <span className="library-card-name">{app.name}</span>
                  <span className="library-card-desc">
                    {app.description || (app.kind === 'app' ? '本地应用' : host)}
                  </span>
                  <span className="library-card-meta">
                    <span>{app.category}</span>
                    <span>{host}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="library-card-edit"
                  onClick={() => setEditing(app)}
                  aria-label={`编辑 ${app.name}`}
                >
                  <MoreHorizontal size={15} strokeWidth={1.9} />
                </button>
                <span className="library-card-arrow" aria-hidden="true">
                  <ArrowUpRight size={13} strokeWidth={1.8} />
                </span>
              </div>
            )
          })}
          <button
            type="button"
            className="library-add"
            onClick={() => openEditor(null)}
            aria-label="添加应用"
          >
            <Plus size={17} strokeWidth={1.8} />
            <span>添加应用</span>
          </button>
        </div>
      )}

      <AppEditor
        open={openFromQuery || editing !== null}
        app={editing}
        onClose={closeEditor}
      />
    </div>
  )
}
