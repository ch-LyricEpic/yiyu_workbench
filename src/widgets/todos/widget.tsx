import { useState } from 'react'
import { ArrowRight, Check, ListTodo, Plus } from 'lucide-react'
import { formatDue, isOverdue, todayKey } from '../../core/date'
import { STORE_KEYS, useStoredState } from '../../core/storage'
import { toast } from '../../core/toast'
import type { Priority, Todo, WidgetDefinition, WidgetProps } from '../../core/types'
import { uid } from '../../core/utils'
import { createSeedData } from '../../data/seed'

const PRIORITY_WEIGHT = { high: 0, normal: 1, low: 2 } as const
const PRIORITIES: Array<{ value: Priority; label: string }> = [
  { value: 'high', label: '高' },
  { value: 'normal', label: '普通' },
  { value: 'low', label: '低' },
]

function sortTodos(todos: Todo[]): Todo[] {
  return [...todos].sort((a, b) => {
    const aDue = a.due ? a.due : '9999-99-99'
    const bDue = b.due ? b.due : '9999-99-99'
    if (aDue !== bDue) return aDue.localeCompare(bDue)
    return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]
  })
}

function TodosWidget({ onNavigate }: WidgetProps) {
  const [todos, setTodos] = useStoredState<Todo[]>(STORE_KEYS.todos, createSeedData().todos)
  const [draft, setDraft] = useState('')
  const [priority, setPriority] = useState<Priority>('normal')
  const open = sortTodos(todos.filter((todo) => !todo.done))
  const done = todos.filter((todo) => todo.done).length
  const progress = todos.length === 0 ? 0 : Math.round((done / todos.length) * 100)

  const addTodo = () => {
    const title = draft.trim()
    if (!title) return
    const next: Todo = {
      id: uid('todo'),
      title,
      note: '',
      done: false,
      priority,
      due: todayKey(),
      createdAt: new Date().toISOString(),
      completedAt: '',
    }
    setTodos((current) => [next, ...current])
    setDraft('')
    setPriority('normal')
    toast(`已加入${PRIORITIES.find((item) => item.value === priority)?.label ?? ''}优先级待办`)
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

  return (
    <>
      <div className="widget-meta-row">
        <span>{open.length} 项未完成</span>
        <span>{done} 项已完成</span>
      </div>

      <div className="quick-add-row">
        <Plus size={13} strokeWidth={2} />
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') addTodo()
          }}
          placeholder="添加一个今日待办…"
          aria-label="添加今日待办"
        />
        {draft.trim() ? (
          <button type="button" className="quick-add-submit" onClick={addTodo}>
            添加
          </button>
        ) : (
          <span className="kbd">↵</span>
        )}
      </div>

      <div className="quick-add-priority-row" role="group" aria-label="待办优先级">
        <span className="quick-add-priority-label">优先级</span>
        {PRIORITIES.map((item) => (
          <button
            key={item.value}
            type="button"
            className="quick-priority-option"
            data-active={priority === item.value}
            data-priority={item.value}
            aria-pressed={priority === item.value}
            onClick={() => setPriority(item.value)}
          >
            <span className="priority-dot" data-priority={item.value} />
            {item.label}
          </button>
        ))}
      </div>

      {open.length === 0 ? (
        <div className="widget-empty" style={{ minHeight: 100 }}>
          <ListTodo size={22} strokeWidth={1.6} />
          <div>
            <div style={{ color: 'var(--label-secondary)', fontWeight: 500 }}>
              {todos.length === 0 ? '还没有待办' : '今天都完成了'}
            </div>
            <div style={{ marginTop: 4 }}>
              {todos.length === 0 ? '写下一件想完成的小事。' : '可以安心休息一会儿。'}
            </div>
          </div>
        </div>
      ) : (
        <ul className="todo-widget-list">
          {open.slice(0, 4).map((todo) => (
            <li className="todo-widget-row" key={todo.id}>
              <button
                type="button"
                className="todo-check"
                aria-label={`完成 ${todo.title}`}
                onClick={() => toggle(todo)}
              >
                <Check size={11} strokeWidth={2.4} />
              </button>
              <button
                type="button"
                className="todo-widget-title"
                onClick={() => onNavigate('/todos')}
              >
                {todo.title}
              </button>
              {todo.due ? (
                <span
                  className="todo-widget-due"
                  data-overdue={isOverdue(todo.due)}
                  data-today={todo.due === todayKey()}
                >
                  {formatDue(todo.due)}
                </span>
              ) : null}
              <span className="priority-dot" data-priority={todo.priority} />
            </li>
          ))}
        </ul>
      )}

      <div className="widget-footer-row">
        <div className="mini-progress">
          <span className="mini-progress-track">
            <span style={{ width: `${progress}%` }} />
          </span>
          <span>{progress}%</span>
        </div>
        <button type="button" className="widget-quiet-button" onClick={() => onNavigate('/todos')}>
          全部待办
          <ArrowRight size={12} strokeWidth={1.8} />
        </button>
      </div>
    </>
  )
}

export const definition: WidgetDefinition = {
  id: 'todos',
  title: '待办事项',
  description: '今天要做的事，以及一点点进度',
  icon: ListTodo,
  defaultSpan: 4,
  component: TodosWidget,
}
