import type { AppLink } from './types'
import { toast } from './toast'
import { normalizeUrl } from './utils'

export function isDesktop(): boolean {
  return Boolean(window.yiyuDesktop?.isDesktop)
}

export async function openAppLink(app: AppLink): Promise<void> {
  const bridge = window.yiyuDesktop
  const target = app.target.trim()
  if (!target) {
    toast('这个应用还没有填写打开地址。', 'info')
    return
  }

  if (app.kind === 'web') {
    const url = normalizeUrl(target)
    if (bridge) {
      const result = await bridge.openExternal(url)
      if (!result.ok) toast(result.error ?? '无法打开链接。', 'info')
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
    return
  }

  if (bridge) {
    const result = await bridge.openPath(target)
    if (!result.ok) toast(result.error ?? '无法启动这个应用。', 'info')
    return
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target) && !/^file:\/\//i.test(target)) {
    window.location.href = target
    return
  }

  try {
    await navigator.clipboard.writeText(target)
    toast('本地软件需要在桌面端运行；路径已复制。', 'info')
  } catch {
    toast('本地软件需要在桌面端运行。', 'info')
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  const bridge = window.yiyuDesktop
  const normalized = normalizeUrl(url)
  if (bridge) {
    const result = await bridge.openExternal(normalized)
    if (!result.ok) toast(result.error ?? '无法打开链接。', 'info')
    return
  }
  window.open(normalized, '_blank', 'noopener,noreferrer')
}

export async function pickApplication(): Promise<string | null> {
  const bridge = window.yiyuDesktop
  if (!bridge) {
    toast('选择本地软件需要在桌面端运行。', 'info')
    return null
  }
  return bridge.pickApplication()
}

/** 提取本地应用 / 快捷方式的系统图标，返回 data URL。 */
export async function getApplicationIcon(target: string): Promise<string | null> {
  const bridge = window.yiyuDesktop
  if (!bridge?.getFileIcon) return null
  try {
    const result = await bridge.getFileIcon(target)
    return result.ok && result.dataUrl ? result.dataUrl : null
  } catch {
    return null
  }
}
