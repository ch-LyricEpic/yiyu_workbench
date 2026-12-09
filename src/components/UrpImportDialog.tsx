import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { FileCode2, ShieldCheck, Upload } from 'lucide-react'
import { Modal } from './Modal'
import { WEEKDAYS, isValidDateKey } from '../core/date'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { Course, Settings } from '../core/types'
import { applyUrpDrafts, parseUrpHtml, type UrpCourseDraft, type UrpParseResult } from '../core/urp'
import { formatWeeks, semesterStartDefault, teachingWeekFor, weeksOverlap } from '../core/weeks'
import { defaultSettings } from '../data/seed'
import { periodLabel } from '../widgets/schedule'

interface UrpImportDialogProps {
  open: boolean
  onClose: () => void
}

const MAX_FILE_SIZE = 4 * 1024 * 1024

/** URP 页面常见 GBK/GB2312 编码，不能直接按 UTF-8 读文件。 */
function decodeHtml(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const decode = (encoding: string): string => {
    try {
      return new TextDecoder(encoding).decode(bytes)
    } catch {
      return ''
    }
  }

  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return decode('utf-8').replace(/^\uFEFF/, '')
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode('utf-16le')
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode('utf-16be')

  // 合法的 UTF-8 优先；否则按 <meta charset> 或 GB18030 兜底。
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  if (!utf8.includes('\uFFFD')) return utf8

  const head = new TextDecoder('utf-8').decode(bytes.subarray(0, 4096))
  const declared = head.match(/charset\s*=\s*["']?\s*([\w-]+)/i)?.[1]?.toLowerCase() ?? ''
  if (declared === 'utf-8' || declared === 'utf8') return utf8

  const encoding = declared === 'gb2312' || declared === 'gbk' ? 'gb18030' : declared || 'gb18030'
  return decode(encoding) || utf8
}

export function UrpImportDialog({ open, onClose }: UrpImportDialogProps) {
  const [settings, setSettings] = useStoredState<Settings>(STORE_KEYS.settings, defaultSettings)
  const [courses, setCourses] = useStoredState<Course[]>(STORE_KEYS.courses, [])
  const [html, setHtml] = useState('')
  const [fileName, setFileName] = useState('')
  const [semesterStart, setSemesterStart] = useState('')
  const [replace, setReplace] = useState(false)
  const [result, setResult] = useState<UrpParseResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setHtml('')
    setFileName('')
    setSemesterStart(settings.semesterStart || semesterStartDefault())
    setReplace(false)
    setResult(null)
    setError('')
    setBusy(false)
    // 只在打开时初始化，避免设置变化把已粘贴的内容清空。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const parse = (text: string) => {
    const parsed = parseUrpHtml(text, settings.periods.length)
    setResult(parsed)
    setError(parsed.drafts.length === 0 ? (parsed.warnings[0] ?? '没有识别到课程。') : '')
    return parsed
  }

  const handleParse = () => {
    if (!html.trim()) {
      setError('先粘贴 URP 课表页面的 HTML，或选择一个 .html 文件。')
      return
    }
    parse(html)
  }

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (file.size > MAX_FILE_SIZE) {
      setError('文件超过 4MB，请只保存课表页面，或直接粘贴源码。')
      return
    }

    setBusy(true)
    setError('')
    try {
      const text = decodeHtml(await file.arrayBuffer())
      setHtml(text)
      setFileName(`${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB`)
      parse(text)
    } catch {
      setError('读取文件失败，请换一个文件再试。')
    } finally {
      setBusy(false)
    }
  }

  const resetParsed = () => {
    setResult(null)
    setError('')
  }

  const handleImport = () => {
    if (!result || result.drafts.length === 0) return

    const { courses: next, added, merged } = applyUrpDrafts(courses, result.drafts, replace)
    setCourses(next)

    const hasStart = isValidDateKey(semesterStart)
    setSettings((current) => ({
      ...current,
      semesterStart: hasStart ? semesterStart : '',
    }))

    const summary =
      added > 0
        ? `已导入 ${added} 门课程${merged > 0 ? `，合并 ${merged} 门` : ''}`
        : `已合并 ${merged} 门课程`
    toast(hasStart ? summary : `${summary}，未设置教学周起始日期`)
    onClose()
  }

  const conflicts = result
    ? result.drafts.filter((draft) =>
        courses.some(
          (course) =>
            course.day === draft.day &&
            draft.start <= course.end &&
            draft.end >= course.start &&
            weeksOverlap(draft.weeks, course.weeks) &&
            !(
              course.name === draft.name &&
              course.start === draft.start &&
              course.end === draft.end &&
              course.teacher === draft.teacher &&
              course.location === draft.location
            ),
        ),
      )
    : []

  const hasWeeks = Boolean(result?.drafts.some((draft) => draft.weeks && draft.weeks.length > 0))
  const previewDrafts = result
    ? [...result.drafts].sort(
        (a, b) => a.day - b.day || a.start - b.start || a.name.localeCompare(b.name, 'zh-CN'),
      )
    : []
  const previewWeek = teachingWeekFor(new Date(), semesterStart)

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      footerSpread
      title="从 URP 导入课程表"
      subtitle="粘贴 URP 课表页面的 HTML，或选择保存下来的网页文件。"
      footer={
        <>
          <span className="field-hint">
            {result && result.drafts.length > 0
              ? `识别到 ${result.drafts.length} 门课程`
              : '只在本机解析，不会上传。'}
          </span>
          <div className="urp-footer-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              取消
            </button>
            {result && result.drafts.length > 0 ? (
              <>
                <button type="button" className="btn btn-ghost" onClick={resetParsed}>
                  重新解析
                </button>
                <button type="button" className="btn btn-primary" onClick={handleImport}>
                  导入 {result.drafts.length} 门课
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleParse}
                disabled={busy || !html.trim()}
              >
                {busy ? '读取中…' : '解析预览'}
              </button>
            )}
          </div>
        </>
      }
    >
      <div className="urp-import">
        <ol className="urp-steps">
          <li>
            <span>1</span>
            <div>登录 URP，打开「课表查询」，显示本学期的课程表。</div>
          </li>
          <li>
            <span>2</span>
            <div>
              在课表页右键「查看网页源代码」，或按 <span className="kbd">Ctrl</span>
              <span className="kbd">S</span> 保存为「网页，仅 HTML」。
            </div>
          </li>
          <li>
            <span>3</span>
            <div>把源码粘贴到下面，或选择保存的 .html 文件。</div>
          </li>
        </ol>

        <div className="field">
          <label className="field-label" htmlFor="urp-html">
            课表 HTML
            <span className="field-hint">不识别时先确认保存的是课表结果页</span>
          </label>
          <textarea
            id="urp-html"
            className="textarea urp-textarea"
            value={html}
            onChange={(event) => {
              setHtml(event.target.value)
              if (result) setResult(null)
              if (error) setError('')
            }}
            placeholder="<!DOCTYPE html> … 把 URP 课表页面的完整源码粘贴到这里 …"
            spellCheck={false}
            data-autofocus
          />
          <div className="urp-file-row">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              <Upload size={13} strokeWidth={1.8} />
              选择 HTML 文件
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".html,.htm,text/html"
              hidden
              onChange={(event) => void handleFile(event)}
            />
            {fileName ? (
              <span className="urp-file-name">
                <FileCode2 size={12} strokeWidth={1.8} />
                {fileName}
              </span>
            ) : null}
            {html ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setHtml('')
                  setFileName('')
                  resetParsed()
                }}
              >
                清空
              </button>
            ) : null}
          </div>
        </div>

        <div className="form-grid">
          <div className="field">
            <label className="field-label" htmlFor="urp-semester">
              开学日期
            </label>
            <input
              id="urp-semester"
              type="date"
              className="input"
              value={semesterStart}
              onChange={(event) => setSemesterStart(event.target.value)}
            />
            <span className="field-hint">
              {!isValidDateKey(semesterStart)
                ? '留空则导入后不按周过滤。'
                : previewWeek !== null && previewWeek >= 1
                  ? `按此日期，本周是第 ${previewWeek} 教学周。`
                  : '按此日期，本周还没开学。'}
            </span>
          </div>
          <div className="field">
            <span className="field-label">导入方式</span>
            <div className="segmented">
              <button
                type="button"
                data-active={!replace}
                aria-pressed={!replace}
                onClick={() => setReplace(false)}
              >
                合并到现有课表
              </button>
              <button
                type="button"
                data-active={replace}
                aria-pressed={replace}
                onClick={() => setReplace(true)}
              >
                覆盖现有课程
              </button>
            </div>
            <span className="field-hint">
              合并时同名同时间同地点的课会合并周次；第一次导入建议覆盖示例课程。
            </span>
          </div>
        </div>

        {settings.periods.length < 12 ? (
          <p className="urp-hint">
            <ShieldCheck size={12} strokeWidth={1.8} />
            当前课表为 {settings.periods.length} 节，导入时超出节次的课程会被忽略。
          </p>
        ) : null}

        {result && result.warnings.length > 0 ? (
          <ul className="urp-warnings">
            {result.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}

        {hasWeeks && !isValidDateKey(semesterStart) ? (
          <p className="urp-hint">
            <ShieldCheck size={12} strokeWidth={1.8} />
            课程带有周次，但没有填写开学日期，导入后会按每周显示。
          </p>
        ) : null}

        {error ? <p className="form-error">{error}</p> : null}

        {result && result.drafts.length > 0 ? (
          <div className="urp-preview">
            <div className="urp-preview-head">
              <span>
                识别到 <strong>{result.drafts.length}</strong> 门课程
              </span>
              {replace ? (
                <span className="urp-ok">覆盖导入，将替换现有课程</span>
              ) : conflicts.length > 0 ? (
                <span className="urp-conflict">
                  {conflicts.length} 门与现有课程在同一周次重叠
                </span>
              ) : (
                <span className="urp-ok">未发现同周次重叠</span>
              )}
            </div>
            <div className="urp-preview-list">
              {previewDrafts.map((draft, index) => (
                <UrpPreviewRow draft={draft} index={index} key={`${draft.name}-${draft.day}-${draft.start}-${index}`} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}

function UrpPreviewRow({ draft, index }: { draft: UrpCourseDraft; index: number }) {
  return (
    <div className="urp-course-row" data-odd={index % 2 === 1}>
      <span className="urp-course-when">
        {WEEKDAYS[draft.day]} · {periodLabel(draft)}
      </span>
      <span className="urp-course-name">{draft.name}</span>
      <span className="urp-course-meta">
        {[draft.teacher, draft.location].filter(Boolean).join(' · ') || '—'}
      </span>
      <span className="urp-week-badge">{formatWeeks(draft.weeks)}</span>
    </div>
  )
}
