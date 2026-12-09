import { normalizeUrl } from './utils'

const PROBE_TIMEOUT = 2000

/** 网页版按常见路径探测；桌面端会先解析页面里的 icon 声明。 */
const ICON_PATHS = ['/favicon.ico', '/favicon.png', '/favicon.svg', '/apple-touch-icon.png']

/**
 * 尝试获取网站图标。
 * - Electron 中通过主进程抓取页面并解析 <link rel="icon">，返回 data URL；
 * - 网页版退回常见 favicon 路径探测，返回可加载的远程地址。
 */
export async function fetchWebsiteIcon(rawUrl: string): Promise<string | null> {
  if (typeof window === 'undefined') return null

  let url: URL
  try {
    url = new URL(normalizeUrl(rawUrl))
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

  const bridge = window.yiyuDesktop
  if (bridge?.fetchIcon) {
    try {
      const result = await bridge.fetchIcon(url.toString())
      if (result.ok && result.dataUrl) return result.dataUrl
    } catch {
      // 主进程抓取失败时继续尝试常见路径。
    }
  }

  return firstLoadable(ICON_PATHS.map((path) => `${url.origin}${path}`))
}

function firstLoadable(candidates: string[]): Promise<string | null> {
  if (candidates.length === 0) return Promise.resolve(null)

  return new Promise((resolve) => {
    let settled = false
    let pending = candidates.length

    for (const candidate of candidates) {
      void canLoadImage(candidate).then((ok) => {
        pending -= 1
        if (ok && !settled) {
          settled = true
          resolve(candidate)
          return
        }
        if (pending === 0 && !settled) {
          settled = true
          resolve(null)
        }
      })
    }
  })
}

function canLoadImage(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image()
    let timer = 0

    const finish = (ok: boolean) => {
      window.clearTimeout(timer)
      image.onload = null
      image.onerror = null
      resolve(ok)
    }

    timer = window.setTimeout(() => finish(false), PROBE_TIMEOUT)
    image.onload = () => finish(image.naturalWidth > 0)
    image.onerror = () => finish(false)
    image.referrerPolicy = 'no-referrer'
    image.src = src
  })
}
