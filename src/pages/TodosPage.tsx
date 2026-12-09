import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, ListTodo, Pencil, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { TodoEditor } from '../components/TodoEditor'
import { formatDue, isOverdue, todayKey } from '../core/date'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { Priority, Todo } from '../core/types'
import { uid } from '../core/utils'
import { createSeedData } from '../data/seed'

type Filter = 'all' | 'today' | 'upcoming' | 'done'

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'today', label: '今天' },
  { value: 'upcoming', label: '接下来' },
  { value: 'done', label: '已完成' },
]

const PRIORITY_WEIGHT: Record<Priority, number> = { high: 0, normal: 1, low: 2 }

function sortOpen(todos: Todo[]): Todo[] {
  return [...todos].sort((a, b) => {
    const aDue = a.due || '9999-99-99'
    const bDue = b.due || '9999-99-99'
    if (aDue !== bDue) return aDue.localeCompare(bDue)
    return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]
  })
}

interface TodoGroup {
  key: string
  title: string
  items: Todo[]
}

export function TodosPage() {
  const seed = useMemo(() => createSeedData(), [])
  const [todos, setTodos] = useStoredState<Todo[]>(STORE_KEYS.todos, seed.todos)
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [draft, setDraft] = useState('')
  const [draftDue, setDraftDue] = useState(todayKey())
  const [draftPriority, setDraftPriority] = useState<Priority>('normal')
  const [editing, setEditing] = useState<Todo | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [clearConfirm, setClearConfirm] = useState(false)
  const composerRef = useRef<HTMLInputElement>(null)
  const queryNew = params.get('new') === '1'
  const today = todayKey()

  useEffect(() => {
    if (!queryNew) return
    const timer = window.setTimeout(() => composerRef.current?.focus(), 60)
    return () => window.clearTimeout(timer)
  }, [queryNew])

  const clearQuery = () => {
    if (!params.has('new')) return
    const next = new URLSearchParams(params)
    next.delete('new')
    setParams(next, { replace: true })
  }

  const open = todos.filter((todo) => !todo.done)
  const done = todos
    .filter((todo) => todo.done)
    .slice()
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
  const overlap = open.filter(
    (todo) => todo.due && (todo.due < today || todo.due === today),
  ).length
  const progress = todos.length === 0 ? 0 : Math.round((done.length / todos.length) * 100)

  const groups = useMemo<TodoGroup[]>(() => {
    const sorted = sortOpen(open)
    if (filter === 'today') {
      const items = sorted.filter((todo) => todo.due && todo.due <= today)
      return [{ key: 'today', title: '今天与逾期', items }]
    }
    if (filter === 'upcoming') {
      const items = sorted.filter((todo) => todo.due && todo.due > today)
      return [{ key: 'upcoming', title: '接下来', items }]
    }
    if (filter === 'done') return []
    return [
      {
        key: 'overdue',
        title: '已逾期',
        items: sorted.filter((todo) => todo.due && todo.due < today),
      },
      {
        key: 'today',
        title: '今天',
        items: sorted.filter((todo) => todo.due === today),
      },
      {
        key: 'upcoming',
        title: '接下来',
        items: sorted.filter((todo) => todo.due && todo.due > today),
      },
      {
        key: 'someday',
        title: '没有日期',
        items: sorted.filter((todo) => !todo.due),
      },
    ].filter((group) => group.items.length > 0) as TodoGroup[]
  }, [open, today, filter])

  const addTodo = () => {
    const title = draft.trim()
    if (!title) {
      composerRef.current?.focus()
      return
    }
    const next: Todo = {
      id: uid('todo'),
      title,
      note: '',
      done: false,
      priority: draftPriority,
      due: draftDue,
      createdAt: new Date().toISOString(),
      completedAt: '',
    }
    setTodos((current) => [next, ...current])
    setDraft('')
    setDraftPriority('normal')
    setDraftDue(todayKey())
    clearQuery()
    toast('待办已添加')
    composerRef.current?.focus()
  }

  const toggle = (todo: Todo) => {
    setTodos((current) =>
      current.map((item) =>
        item.id === todo.id
          ? {
              ...item,
              done: !item.done,
              completedAt: !item.done ? new Date().toISOString() : '',
            }
          : item,
      ),
    )
  }

  const removeDone = () => {
    if (!clearConfirm) {
      setClearConfirm(true)
      return
    }
    setTodos((current) => current.filter((todo) => !todo.done))
    setClearConfirm(false)
    toast('已清除完成项')
  }

  const totalFiltered = filter === 'done' ? done.length : groups.reduce((sum, group) => sum + group.items.length, 0)
  const visibleGroups = filter === 'done' ? [] : groups

  const renderRow = (todo: Todo) => (
    <li className="todo-row" data-done={todo.done} key={todo.id}>
      <button
        type="button"
        className="todo-row-check"
        onClick={() => toggle(todo)}
        aria-label={todo.done ? `恢复 ${todo.title}` : `完成 ${todo.title}`}
      >
        <Check size={12} strokeWidth={2.3} />
      </button>
      <div className="todo-row-copy">
        <div className="todo-row-title">{todo.title}</div>
        {todo.note ? <p className="todo-row-note">{todo.note}</p> : null}
        <div className="todo-row-meta">
          {todo.due ? (
            <span
              className="todo-due-pill"
              data-overdue={!todo.done && isOverdue(todo.due)}
              data-today={!todo.done && todo.due === today}
            >
              <CalendarDays size={10} strokeWidth={1.8} />
              {formatDue(todo.due)}
            </span>
          ) : null}
          {!todo.done ? (
            <span className="todo-priority" data-priority={todo.priority}>
              {todo.priority === 'high' ? '高优先级' : todo.priority === 'low' ? '低优先级' : '普通'}
            </span>
          ) : null}
        </div>
      </div>
      <div className="todo-row-actions">
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          onClick={() => setEditing(todo)}
          aria-label={`编辑 ${todo.title}`}
        >
          <Pencil size={13} strokeWidth={1.8} />
        </button>
      </div>
    </li>
  )

  return (
    <div className="page">
      <PageHeader
        eyebrow="Tasks"
        title="待办事项"
        subtitle="只记下真正需要完成的事，做完就划掉。"
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              composerRef.current?.focus()
              composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }}
          >
            <Plus size={14} strokeWidth={2} />
            新建待办
          </button>
        }
      />

      <section className="todo-overview">
        <div className="todo-overview-main">
          <span className="todo-overview-label">整体进度</span>
          <div className="todo-overview-bar">
            <span style={{ width: `${progress}%` }} />
          </div>
          <span className="todo-overview-percent">{progress}%</span>
        </div>
        <div className="todo-overview-metrics">
          <div>
            <strong>{open.length}</strong>
            <span>未完成</span>
          </div>
          <div>
            <strong>{overlap}</strong>
            <span>今天到期</span>
          </div>
          <div>
            <strong>{done.length}</strong>
            <span>已完成</span>
          </div>
        </div>
      </section>

      <form
        className="todo-composer"
        onSubmit={(event) => {
          event.preventDefault()
          addTodo()
        }}
      >
        <div className="todo-composer-title">
          <Plus size={15} strokeWidth={2} />
          <input
            ref={composerRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="写下一件要完成的事，按 Enter 保存…"
            aria-label="新待办内容"
          />
        </div>
        <div className="todo-composer-meta">
          <label className="composer-field">
            <CalendarDays size={12} strokeWidth={1.8} />
            <input
              type="date"
              value={draftDue}
              onChange={(event) => setDraftDue(event.target.value)}
              aria-label="截止日期"
            />
          </label>
          <label className="composer-field">
            <span
              className="priority-dot"
              data-priority={draftPriority}
              style={{ width: 6, height: 6 }}
            />
            <select
              value={draftPriority}
              onChange={(event) => setDraftPriority(event.target.value as Priority)}
              aria-label="优先级"
            >
              <option value="high">高优先级</option>
              <option value="normal">普通</option>
              <option value="low">低优先级</option>
            </select>
          </label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!draft.trim()}>
            添加
          </button>
        </div>
      </form>

      <div className="list-filter-row">
        <div className="list-filters" role="group" aria-label="筛选待办">
          {FILTERS.map((item) => (
            <button
              type="button"
              key={item.value}
              className="chip"
              data-active={filter === item.value}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
              {item.value === 'done' && done.length > 0 ? ` ${done.length}` : ''}
            </button>
          ))}
        </div>
        <span className="list-filter-count">{totalFiltered} 项</span>
      </div>

      {filter === 'done' ? (
        done.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <div className="empty-state-icon">
                <Check size={18} strokeWidth={1.8} />
              </div>
              <div className="empty-state-title">还没有完成的事</div>
              <div className="empty-state-desc">做完一件，就来这里划掉它。</div>
            </div>
          </div>
        ) : (
          <ul className="todo-list">{done.map(renderRow)}</ul>
        )
      ) : visibleGroups.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <ListTodo size={18} strokeWidth={1.7} />
            </div>
            <div className="empty-state-title">
              {todos.length === 0 ? '待办清单是空的' : '这个筛选下没有事项'}
            </div>
            <div className="empty-state-desc">
              {todos.length === 0 ? '从上面写下一件小事开始。' : '换个筛选看看，或者添加一项。'}
            </div>
          </div>
        </div>
      ) : (
        <div className="todo-groups">
          {visibleGroups.map((group) => (
            <section key={group.key}>
              <div className="todo-group-head">
                <h2>{group.title}</h2>
                <span>{group.items.length}</span>
              </div>
              <ul className="todo-list">{group.items.map(renderRow)}</ul>
            </section>
          ))}
        </div>
      )}

      {done.length > 0 && filter !== 'done' ? (
        <div className="todo-done-section">
          <button
            type="button"
            className="todo-done-toggle"
            onClick={() => setShowDone((current) => !current)}
            aria-expanded={showDone}
          >
            <ChevronDown
              size={14}
              strokeWidth={1.8}
              style={{ transform: showDone ? 'rotate(180deg)' : 'none' }}
            />
            已完成 {done.length} 项
          </button>
          {showDone ? <ul className="todo-list todo-list-done">{done.map(renderRow)}</ul> : null}
          <button
            type="button"
            className="todo-clear"
            onClick={removeDone}
            onBlur={() => setClearConfirm(false)}
          >
            {clearConfirm ? '再点一次清除已完成' : '清除已完成'}
          </button>
        </div>
      ) : null}

      <TodoEditor open={editing !== null} todo={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
