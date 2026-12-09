import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { Priority, Todo } from '../core/types'
import { createSeedData } from '../data/seed'
import { Modal } from './Modal'

interface TodoEditorProps {
  open: boolean
  todo: Todo | null
  onClose: () => void
}

const PRIORITIES: Array<{ value: Priority; label: string }> = [
  { value: 'high', label: '高' },
  { value: 'normal', label: '普通' },
  { value: 'low', label: '低' },
]

export function TodoEditor({ open, todo, onClose }: TodoEditorProps) {
  const [, setTodos] = useStoredState<Todo[]>(STORE_KEYS.todos, createSeedData().todos)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState<Priority>('normal')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open || !todo) return
    setTitle(todo.title)
    setNote(todo.note)
    setDue(todo.due)
    setPriority(todo.priority)
    setError('')
    setConfirmDelete(false)
  }, [open, todo])

  const handleSave = () => {
    if (!todo) return
    if (!title.trim()) {
      setError('待办总得有个名字。')
      return
    }
    setTodos((current) =>
      current.map((item) =>
        item.id === todo.id
          ? {
              ...item,
              title: title.trim(),
              note: note.trim(),
              due,
              priority,
            }
          : item,
      ),
    )
    toast('待办已更新')
    onClose()
  }

  const handleDelete = () => {
    if (!todo) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setTodos((current) => current.filter((item) => item.id !== todo.id))
    toast('待办已删除')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="编辑待办"
      subtitle="改一改截止时间，或者把细节记下来。"
      footerSpread
      footer={
        <>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleDelete}
            onBlur={() => setConfirmDelete(false)}
          >
            <Trash2 size={14} strokeWidth={1.8} />
            {confirmDelete ? '再点一次确认删除' : '删除'}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              保存修改
            </button>
          </div>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 17 }}>
        <div className="field">
          <label className="field-label" htmlFor="todo-title">
            待办内容
          </label>
          <input
            id="todo-title"
            className="input"
            data-autofocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={80}
          />
        </div>

        <div className="form-grid">
          <div className="field">
            <label className="field-label" htmlFor="todo-due">
              截止日期
              <span className="field-hint">可选</span>
            </label>
            <input
              id="todo-due"
              type="date"
              className="input"
              value={due}
              onChange={(event) => setDue(event.target.value)}
            />
          </div>
          <div className="field">
            <span className="field-label">优先级</span>
            <div className="segmented" style={{ width: 'fit-content' }}>
              {PRIORITIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  data-active={priority === item.value}
                  onClick={() => setPriority(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="todo-note">
            备注
            <span className="field-hint">可选</span>
          </label>
          <textarea
            id="todo-note"
            className="textarea"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="补充一点上下文，未来的你会感谢现在的你。"
            maxLength={400}
          />
        </div>

        {error ? <p className="form-error">{error}</p> : null}
      </div>
    </Modal>
  )
}
