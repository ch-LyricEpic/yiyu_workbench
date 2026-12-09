const MAX_DATA_URL_LENGTH = 2_100_000
const MAX_EDGE = 2560
const MAX_WALLPAPER_FILE_SIZE = 20_000_000
const MAX_ICON_EDGE = 256
const MAX_ICON_FILE_SIZE = 8_000_000

function loadImage(source: string, timeoutMs = 0): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    let timer = 0

    const cleanup = () => {
      if (timer) window.clearTimeout(timer)
      image.onload = null
      image.onerror = null
    }

    image.onload = () => {
      cleanup()
      resolve(image)
    }
    image.onerror = () => {
      cleanup()
      reject(new Error('无法读取这张图片，请换一张试试。'))
    }
    if (timeoutMs > 0) {
      timer = window.setTimeout(() => {
        cleanup()
        reject(new Error('图片加载超时。'))
      }, timeoutMs)
    }
    image.src = source
  })
}

function renderIcon(image: HTMLImageElement): string {
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error('图片尺寸无效，请换一张试试。')
  }

  const scale = Math.min(1, MAX_ICON_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器无法处理图片。')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.clearRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)

  const webp = canvas.toDataURL('image/webp', 0.9)
  if (webp.startsWith('data:image/webp')) return webp
  return canvas.toDataURL('image/png')
}

/** 上传的应用图标：压到 256px 内，保留透明通道。 */
export async function prepareAppIcon(file: File): Promise<string> {
  const looksLikeImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg|ico|avif)$/i.test(file.name)
  if (!looksLikeImage) {
    throw new Error('请选择图片文件（PNG、JPG、WebP、SVG、ICO 等）。')
  }
  if (file.size > MAX_ICON_FILE_SIZE) {
    throw new Error('图标文件不能超过 8MB。')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    return renderIcon(await loadImage(objectUrl))
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

/**
 * 把自动获取到的图标压到 256px 内。
 * 远程图片如果受 CORS 限制无法写入 canvas，就保留原地址。
 */
export async function prepareIconSource(source: string): Promise<string> {
  try {
    return renderIcon(await loadImage(source, 4000))
  } catch {
    return source
  }
}

export async function prepareWallpaper(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件（JPG、PNG、WebP 等）。')
  }
  if (file.size > MAX_WALLPAPER_FILE_SIZE) {
    throw new Error('图片文件不能超过 20MB，请先压缩后再上传。')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await loadImage(objectUrl)
    const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法处理图片。')
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, width, height)

    let dataUrl = canvas.toDataURL('image/webp', 0.92)
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/webp', 0.86)
    }
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.88)
    }
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('图片处理后仍然太大，请换一张尺寸更小的图片。')
    }
    return dataUrl
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function isWallpaperUrl(value: string): boolean {
  const url = value.trim()
  if (!url) return false
  if (/^data:image\//i.test(url)) return url.length <= MAX_DATA_URL_LENGTH
  return /^https?:\/\//i.test(url)
}

export function wallpaperCssValue(value: string): string {
  const url = value.trim()
  if (!isWallpaperUrl(url)) return ''
  return `url("${url.replace(/["\\\n\r]/g, '')}")`
}

export function probeWallpaperUrl(value: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timer = window.setTimeout(() => {
      reject(new Error('图片加载超时，请检查链接或换一张图片。'))
    }, 10_000)
    image.onload = () => {
      window.clearTimeout(timer)
      resolve()
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('这个图片地址无法加载，请检查链接是否可访问。'))
    }
    image.src = value
  })
}
