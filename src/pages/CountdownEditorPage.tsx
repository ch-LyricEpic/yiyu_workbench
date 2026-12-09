import { useEffect, useState } from 'react'
import { ArrowLeft, Save, Trash2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { CountdownCard } from '../components/CountdownCard'
import { PageHeader } from '../components/PageHeader'
import { addDaysKey, isValidDateKey, todayKey } from '../core/date'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { Countdown } from '../core/types'
import { uid } from '../core/utils'
import { createSeedData } from '../data/seed'

export function CountdownEditorPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [countdowns, setCountdowns] = useStoredState<Countdown[]>(
    STORE_KEYS.countdowns,
    createSeedData().countdowns,
  )
  const editing = id ? countdowns.find((item) => item.id === id) : undefined

  const [title, setTitle] = useState(editing?.title ?? '')
  const [date, setDate] = useState(editing?.date ?? addDaysKey(7))
  const [note, setNote] = useState(editing?.note ?? '')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (editing) {
      setTitle(editing.title)
      setDate(editing.date)
      setNote(editing.note)
    } else {
      setTitle('')
      setDate(addDaysKey(7))
      setNote('')
    }
    setError('')
    setConfirmDelete(false)
  }, [id])

  if (id && !editing) {
    return (
      <div className="page">
        <PageHeader
          eyebrow="Countdowns"
          title="找不到这个倒数日"
          subtitle="它可能已经被删除，或者链接不完整。"
          actions={
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => navigate('/countdowns')}
            >
              <ArrowLeft size={14} strokeWidth={1.8} />
              返回倒数日
            </button>
          }
        />
      </div>
    )
  }

  const trimmedTitle = title.trim()
  const previewDate = isValidDateKey(date) ? date : todayKey()
  const preview: Countdown = {
    id: 'countdown-preview',
    title: trimmedTitle || '倒数日名称',
    date: previewDate,
    note: note.trim(),
    createdAt: '',
  }

  const handleSave = () => {
    if (!trimmedTitle) {
      setError('给这个日子起个名字。')
      return
    }
    if (!isValidDateKey(date)) {
      setError('请选择一个有效的日期。')
      return
    }

    if (editing) {
      setCountdowns((current) =>
        current.map((item) =>
          item.id === editing.id
            ? { ...item, title: trimmedTitle, date, note: note.trim() }
            : item,
        ),
      )
      toast('倒数日已更新')
    } else {
      const next: Countdown = {
        id: uid('countdown'),
        title: trimmedTitle,
        date,
        note: note.trim(),
        createdAt: new Date().toISOString(),
      }
      setCountdowns((current) => [...current, next])
      toast('倒数日已添加')
    }
    navigate('/countdowns')
  }

  const handleDelete = () => {
    if (!editing) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setCountdowns((current) => current.filter((item) => item.id !== editing.id))
    toast('倒数日已删除')
    navigate('/countdowns')
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Countdowns"
        title={editing ? '编辑倒数日' : '添加倒数日'}
        subtitle={editing ? '调整这个日子的名字、日期或备注。' : '记下一个值得等待的日子。'}
        actions={
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/countdowns')}
          >
            <ArrowLeft size={14} strokeWidth={1.8} />
            返回
          </button>
        }
      />

      <div className="countdown-editor-layout">
        <section className="card countdown-form-card">
          <div className="countdown-form">
            <div className="field">
              <label className="field-label" htmlFor="countdown-title">
                名称
              </label>
              <input
                id="countdown-title"
                className="input"
                data-autofocus
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  if (error) setError('')
                }}
                placeholder="例如：期末考试、生日、出发去旅行"
                maxLength={60}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="countdown-date">
                目标日期
              </label>
              <input
                id="countdown-date"
                type="date"
                className="input"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value)
                  if (error) setError('')
                }}
              />
              <span className="field-hint">
                未到达显示蓝色，已经过去显示橙色并自动标注「已经」。
              </span>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="countdown-note">
                备注
                <span className="field-hint">可选</span>
              </label>
              <textarea
                id="countdown-note"
                className="textarea"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="想对这个日子说点什么…"
                maxLength={300}
                rows={4}
              />
            </div>

            {error ? <p className="form-error">{error}</p> : null}

            <div className="countdown-form-actions">
              {editing ? (
                <button type="button" className="btn btn-danger" onClick={handleDelete}>
                  <Trash2 size={14} strokeWidth={1.8} />
                  {confirmDelete ? '再点一次确认删除' : '删除'}
                </button>
              ) : (
                <span />
              )}
              <div className="countdown-form-buttons">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => navigate('/countdowns')}
                >
                  取消
                </button>
                <button type="button" className="btn btn-primary" onClick={handleSave}>
                  <Save size={14} strokeWidth={1.8} />
                  {editing ? '保存修改' : '保存倒数日'}
                </button>
              </div>
            </div>
          </div>
        </section>

        <aside className="countdown-preview-panel">
          <span className="countdown-preview-label">预览</span>
          <CountdownCard countdown={preview} preview />
          <p className="countdown-preview-note">
            保存后会出现在倒数日列表里，按距离今天的远近排序。
          </p>
        </aside>
      </div>
    </div>
  )
}
