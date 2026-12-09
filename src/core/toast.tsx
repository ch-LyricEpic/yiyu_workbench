import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Info } from 'lucide-react'

interface ToastItem {
  id: number
  message: string
  tone: 'success' | 'info'
}

type PushToast = (message: string, tone?: ToastItem['tone']) => void

let pushToastExternal: PushToast | null = null
let nextId = 1

export function toast(message: string, tone: ToastItem['tone'] = 'success'): void {
  if (pushToastExternal) {
    pushToastExternal(message, tone)
    return
  }
  window.yiyuToast?.(message)
}

export function ToastViewport() {
  const [items, setItems] = useState<ToastItem[]>([])
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const remove = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id))
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
  }, [])

  const push = useCallback<PushToast>(
    (message, tone = 'success') => {
      const id = nextId++
      setItems((current) => [...current.slice(-2), { id, message, tone }])
      timers.current.set(
        id,
        setTimeout(() => remove(id), 2600),
      )
    },
    [remove],
  )

  useEffect(() => {
    pushToastExternal = push
    window.yiyuToast = (message) => push(message)
    return () => {
      pushToastExternal = null
      delete window.yiyuToast
      timers.current.forEach((timer) => clearTimeout(timer))
      timers.current.clear()
    }
  }, [push])

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {items.map((item) => (
        <div className="toast" key={item.id}>
          {item.tone === 'success' ? (
            <CheckCircle2 size={15} strokeWidth={1.8} />
          ) : (
            <Info size={15} strokeWidth={1.8} />
          )}
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  )
}
