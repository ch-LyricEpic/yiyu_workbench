const { app, BrowserWindow, dialog, ipcMain, nativeImage, net, session, shell } = require('electron')
const fs = require('node:fs')
const https = require('node:https')
const path = require('node:path')
const zlib = require('node:zlib')
const { createLanUploadService } = require('./lan-upload-service.cjs')

const DEV_URL = process.env.VITE_DEV_SERVER_URL
const APP_ID = 'com.yiyu.workbench'
const MIN_ZOOM_FACTOR = 0.9
const MAX_ZOOM_FACTOR = 1.5
let mainWindow = null
let desiredZoomFactor = 1
let zoomTimer = null

const lanUploadService = createLanUploadService({
  onEvent: (event) => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('lanUpload:event', event)
    }
  },
})

async function chooseLanUploadDirectory(defaultPath) {
  const fallback =
    typeof defaultPath === 'string' && fs.existsSync(defaultPath)
      ? defaultPath
      : app.getPath('downloads')
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择文件保存目录',
    buttonLabel: '使用此文件夹',
    defaultPath: fallback,
    properties: ['openDirectory', 'createDirectory'],
  })
  if (result.canceled || !result.filePaths[0]) return null
  return result.filePaths[0]
}

function isDirectoryPath(value) {
  if (typeof value !== 'string' || value.trim() === '') return false
  try {
    return fs.statSync(value).isDirectory()
  } catch {
    return false
  }
}

function clampZoomFactor(value) {
  return Math.min(MAX_ZOOM_FACTOR, Math.max(MIN_ZOOM_FACTOR, value))
}

function applyZoomFactor() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return
  try {
    mainWindow.webContents.setZoomFactor(desiredZoomFactor)
  } catch {
    // 窗口正在切换全屏或销毁时可能暂时不可用，下一次窗口事件会重试。
  }
}

function scheduleZoomApply(delay = 0) {
  if (zoomTimer) {
    clearTimeout(zoomTimer)
    zoomTimer = null
  }
  if (delay <= 0) {
    applyZoomFactor()
    return
  }
  zoomTimer = setTimeout(() => {
    zoomTimer = null
    applyZoomFactor()
  }, delay)
}

/** 全屏/最大化切换后 Chromium 可能重置缩放，分批补回锁定值。 */
function reapplyZoomAfterWindowChange() {
  scheduleZoomApply(0)
  setTimeout(applyZoomFactor, 80)
  setTimeout(applyZoomFactor, 240)
  setTimeout(applyZoomFactor, 600)
}

if (app.isPackaged) {
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR
  app.setPath(
    'userData',
    portableDir
      ? path.join(portableDir, 'yiyu-data')
      : path.join(app.getPath('appData'), 'yiyu-workbench'),
  )
}

function isWebUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:'
  } catch {
    return false
  }
}

function isProtocol(value) {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) && !/^[a-z]:\\/i.test(value)
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    title: '一隅 · 个人工作台',
    backgroundColor: '#ffffff',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  })

  mainWindow.once('ready-to-show', () => mainWindow.show())

  void mainWindow.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {})

  mainWindow.webContents.on('did-finish-load', () => applyZoomFactor())
  mainWindow.webContents.on('zoom-changed', (event) => {
    event.preventDefault()
    applyZoomFactor()
  })
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || (!input.control && !input.meta)) return
    const key = String(input.key || '').toLowerCase()
    if (key === '+' || key === '=' || key === '-' || key === '_' || key === '0') {
      event.preventDefault()
      applyZoomFactor()
    }
  })

  for (const eventName of [
    'enter-full-screen',
    'leave-full-screen',
    'enter-html-full-screen',
    'leave-html-full-screen',
    'maximize',
    'unmaximize',
    'restore',
  ]) {
    mainWindow.on(eventName, reapplyZoomAfterWindowChange)
  }
  mainWindow.on('show', applyZoomFactor)
  mainWindow.on('focus', applyZoomFactor)
  mainWindow.on('resize', () => scheduleZoomApply(120))

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL)
  } else {
    const indexFile = app.isPackaged
      ? path.join(process.resourcesPath, 'dist', 'index.html')
      : path.join(__dirname, '..', 'dist', 'index.html')
    if (!fs.existsSync(indexFile)) {
      dialog.showErrorBox(
        '无法启动一隅',
        app.isPackaged
          ? '安装包缺少前端资源，请重新安装或重新构建。'
          : '找不到 dist/index.html，请先在项目根目录运行 npm run build。',
      )
      app.quit()
      return
    }
    mainWindow.loadFile(indexFile)
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow.webContents.getURL()
    if (url === current) return
    if (DEV_URL && url.startsWith(DEV_URL)) return
    event.preventDefault()
    if (isWebUrl(url)) shell.openExternal(url)
  })

  mainWindow.on('closed', () => {
    mainWindow = null
    if (zoomTimer) {
      clearTimeout(zoomTimer)
      zoomTimer = null
    }
  })
}

ipcMain.handle('desktop:openExternal', async (_event, rawUrl) => {
  if (typeof rawUrl !== 'string' || !isWebUrl(rawUrl)) {
    return { ok: false, error: '这个链接的协议不受支持。' }
  }
  try {
    await shell.openExternal(rawUrl)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '无法打开链接。' }
  }
})

ipcMain.handle('desktop:openPath', async (_event, rawPath) => {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') {
    return { ok: false, error: '应用路径为空。' }
  }
  const target = rawPath.trim()
  try {
    if (isProtocol(target)) {
      await shell.openExternal(target)
      return { ok: true }
    }
    if (!path.isAbsolute(target)) {
      return { ok: false, error: '请填写绝对路径，例如 C:\\Program Files\\App\\App.exe。' }
    }
    if (!fs.existsSync(target)) {
      return { ok: false, error: '找不到这个应用，路径可能已经变了。' }
    }
    const message = await shell.openPath(target)
    if (message) return { ok: false, error: message }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '无法启动应用。' }
  }
})

ipcMain.handle('desktop:pickApplication', async () => {
  if (!mainWindow) return null
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择要添加到工作台的应用',
    properties: ['openFile'],
    filters: [
      { name: '应用与快捷方式', extensions: ['exe', 'lnk', 'bat', 'cmd', 'app'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
})

const ICON_MIME = {
  ico: 'image/x-icon',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
}

const DIRECT_ICON_EXTENSIONS = new Set(['.ico', '.png', '.jpg', '.jpeg', '.webp', '.gif'])

function expandEnvironmentVariables(value) {
  return value.replace(/%([^%]+)%/g, (match, name) => {
    const replacement = process.env[name]
    return replacement === undefined ? match : replacement
  })
}

function normalizeIconPath(value, baseDir) {
  if (typeof value !== 'string') return ''
  let candidate = value.trim().replace(/^"|"$/g, '')
  candidate = candidate.replace(/,\s*-?\d+$/, '')
  if (!candidate) return ''
  candidate = expandEnvironmentVariables(candidate)
  if (!path.isAbsolute(candidate)) candidate = path.resolve(baseDir, candidate)
  return candidate
}

/** .lnk 的自定义图标 / 目标程序 / 快捷方式本身，按优先级返回。 */
function shortcutIconCandidates(shortcutPath) {
  const candidates = []
  const seen = new Set()
  const add = (value, baseDir = path.dirname(shortcutPath)) => {
    const candidate = normalizeIconPath(value, baseDir)
    if (!candidate || !fs.existsSync(candidate)) return
    const key = candidate.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    candidates.push(candidate)
  }

  try {
    const shortcut = shell.readShortcutLink(shortcutPath)
    const iconExtension = path.extname(shortcut.icon || '').toLowerCase()
    if (DIRECT_ICON_EXTENSIONS.has(iconExtension)) {
      add(shortcut.icon)
    }
    add(shortcut.target)
    add(shortcut.icon)
  } catch {
    // readShortcutLink 只支持 Windows .lnk；失败时仍尝试快捷方式本身。
  }

  add(shortcutPath)
  return candidates
}

async function fileIconDataUrl(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null

  const extension = path.extname(filePath).toLowerCase()
  if (DIRECT_ICON_EXTENSIONS.has(extension)) {
    try {
      const direct = nativeImage.createFromPath(filePath)
      if (!direct.isEmpty()) return direct.toDataURL()
    } catch {
      // 继续尝试系统文件图标。
    }
  }

  for (const size of ['large', 'normal']) {
    try {
      const image = await app.getFileIcon(filePath, { size })
      if (!image.isEmpty()) return image.toDataURL()
    } catch {
      // 单个候选失败不影响后续候选。
    }
  }

  return null
}

function isHttpUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

async function fetchWithTimeout(url, timeoutMs, init = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await net.fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: 'follow',
    })
  } finally {
    clearTimeout(timer)
  }
}

function normalizeBilibiliCookie(rawCookie) {
  if (typeof rawCookie !== 'string') return ''
  let cookie = rawCookie
    .trim()
    .replace(/^cookie\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
  if (!cookie) return ''
  if (!/sessdata\s*=/i.test(cookie)) cookie = `SESSDATA=${cookie}`
  return cookie
}

const BILIBILI_PARTITION = 'persist:yiyu-bilibili'
const BILIBILI_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

function getBilibiliSession() {
  return session.fromPartition(BILIBILI_PARTITION)
}

async function readBilibiliCookieHeader() {
  const cookies = await getBilibiliSession().cookies.get({})
  return cookies
    .filter((cookie) => cookie.domain?.endsWith('bilibili.com'))
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join('; ')
}

async function clearBilibiliSession() {
  try {
    await getBilibiliSession().clearStorageData({ storages: ['cookies'] })
  } catch {
    // A locked cookie store should not prevent the fallback login attempt.
  }
}

function waitForBilibiliLogin(loginWindow) {
  return new Promise((resolve) => {
    let done = false
    let interval = null
    let timeout = null
    const finish = (cookie) => {
      if (done) return
      done = true
      clearInterval(interval)
      clearTimeout(timeout)
      resolve(cookie)
    }
    const check = async () => {
      if (done) return
      try {
        const cookie = await readBilibiliCookieHeader()
        if (/SESSDATA=/i.test(cookie)) finish(cookie)
      } catch {
        // Keep waiting for the login window to become readable.
      }
    }
    interval = setInterval(() => void check(), 800)
    timeout = setTimeout(() => finish(''), 5 * 60 * 1000)
    loginWindow.on('closed', () => finish(''))
    void check()
  })
}

async function openBilibiliLoginWindow() {
  const loginWindow = new BrowserWindow({
    parent: mainWindow ?? undefined,
    modal: Boolean(mainWindow),
    width: 480,
    height: 760,
    minWidth: 360,
    minHeight: 560,
    title: '登录 B 站 · 一隅',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      partition: BILIBILI_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  })
  loginWindow.once('ready-to-show', () => loginWindow.show())
  try {
    await loginWindow.loadURL('https://passport.bilibili.com/login', {
      userAgent: BILIBILI_USER_AGENT,
    })
  } catch {
    if (!loginWindow.isDestroyed()) loginWindow.close()
    return ''
  }
  const cookie = await waitForBilibiliLogin(loginWindow)
  if (!loginWindow.isDestroyed()) loginWindow.close()
  return cookie
}

async function loginBilibiliWatchLater() {
  let cookie = await readBilibiliCookieHeader()
  if (cookie) {
    try {
      return await fetchBilibiliWatchLater(cookie)
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (!/Cookie|登录/i.test(message)) throw error
      await clearBilibiliSession()
      cookie = ''
    }
  }

  const loggedInCookie = await openBilibiliLoginWindow()
  if (!loggedInCookie) return { canceled: true, items: [], total: 0 }
  return fetchBilibiliWatchLater(loggedInCookie)
}

function requestBilibiliJson(url, cookie) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: {
          Cookie: cookie,
          Referer: 'https://www.bilibili.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          Accept: 'application/json, text/plain, */*',
          'Accept-Encoding': 'gzip, deflate, br',
        },
      },
      (response) => {
        if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
          response.resume()
          reject(new Error(`B 站接口返回 ${response.statusCode || 0}，请稍后再试。`))
          return
        }

        let stream = response
        const encoding = String(response.headers['content-encoding'] || '').toLowerCase()
        if (encoding === 'gzip') stream = response.pipe(zlib.createGunzip())
        else if (encoding === 'deflate') stream = response.pipe(zlib.createInflate())
        else if (encoding === 'br') stream = response.pipe(zlib.createBrotliDecompress())

        let body = ''
        stream.setEncoding('utf8')
        stream.on('data', (chunk) => {
          body += chunk
          if (body.length > 2_000_000) {
            request.destroy(new Error('B 站返回内容过大。'))
          }
        })
        stream.on('end', () => {
          try {
            resolve(JSON.parse(body))
          } catch {
            reject(new Error('B 站返回内容无法解析。'))
          }
        })
        stream.on('error', reject)
      },
    )
    request.setTimeout(20_000, () => {
      request.destroy(new Error('B 站请求超时，请稍后再试。'))
    })
    request.on('error', reject)
  })
}

function formatBilibiliDuration(value) {
  const seconds = Number(value)
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = Math.floor(seconds % 60)
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function normalizeBilibiliImageUrl(value) {
  if (typeof value !== 'string') return ''
  let url = value.trim()
  if (url.startsWith('//')) url = `https:${url}`
  if (url.startsWith('http://')) url = `https://${url.slice('http://'.length)}`
  return isHttpUrl(url) ? url : ''
}

async function requestBilibiliImage(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: {
          Referer: 'https://www.bilibili.com/',
          'User-Agent': BILIBILI_USER_AGENT,
          Accept: 'image/avif,image/webp,image/jpeg,image/png,*/*',
          'Accept-Encoding': 'gzip, deflate, br',
        },
      },
      (response) => {
        const contentType = String(response.headers['content-type'] || '').toLowerCase()
        if (
          !response.statusCode ||
          response.statusCode < 200 ||
          response.statusCode >= 300 ||
          (contentType && !contentType.startsWith('image/'))
        ) {
          response.resume()
          reject(new Error('封面图片不可用。'))
          return
        }

        let stream = response
        const encoding = String(response.headers['content-encoding'] || '').toLowerCase()
        if (encoding === 'gzip') stream = response.pipe(zlib.createGunzip())
        else if (encoding === 'deflate') stream = response.pipe(zlib.createInflate())
        else if (encoding === 'br') stream = response.pipe(zlib.createBrotliDecompress())

        const chunks = []
        let total = 0
        stream.on('data', (chunk) => {
          total += chunk.length
          if (total > 8 * 1024 * 1024) {
            request.destroy(new Error('封面图片过大。'))
            return
          }
          chunks.push(chunk)
        })
        stream.on('end', () => resolve(Buffer.concat(chunks)))
        stream.on('error', reject)
      },
    )
    request.setTimeout(8_000, () => {
      request.destroy(new Error('封面请求超时。'))
    })
    request.on('error', reject)
  })
}

async function fetchBilibiliCoverDataUrl(source) {
  const url = normalizeBilibiliImageUrl(source)
  if (!url) return ''
  try {
    const buffer = await requestBilibiliImage(url)
    if (buffer.length === 0) return ''
    const image = nativeImage.createFromBuffer(buffer)
    if (image.isEmpty()) return ''
    const size = image.getSize()
    const targetWidth = Math.min(280, size.width)
    const resized =
      size.width > targetWidth ? image.resize({ width: targetWidth, quality: 'good' }) : image
    const jpeg = resized.toJPEG(70)
    if (jpeg.length === 0 || jpeg.length > 300_000) return ''
    return `data:image/jpeg;base64,${jpeg.toString('base64')}`
  } catch {
    return ''
  }
}

async function attachBilibiliCovers(items) {
  let cursor = 0
  const worker = async () => {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      const item = items[index]
      const source = item.coverSource
      delete item.coverSource
      if (!source) continue
      const cover = await fetchBilibiliCoverDataUrl(source)
      if (cover) item.cover = cover
    }
  }
  await Promise.all(Array.from({ length: 6 }, () => worker()))
  return items
}

async function fetchBilibiliWatchLater(rawCookie) {
  const cookie = normalizeBilibiliCookie(rawCookie)
  if (!cookie) throw new Error('请填写 B 站 Cookie。')

  const items = []
  let total = 0
  for (let page = 1; page <= 5; page += 1) {
    const url = `https://api.bilibili.com/x/v2/history/toview?pn=${page}&ps=100&jsonp=jsonp`
    const payload = await requestBilibiliJson(url, cookie)
    if (payload.code !== 0) {
      const messages = {
        '-101': 'Cookie 已失效或没有登录，请重新登录 B 站后再试。',
        '-352': 'B 站触发了风控，请稍后再试或更换网络。',
        '-400': '请求参数被 B 站拒绝，请稍后再试。',
      }
      throw new Error(messages[String(payload.code)] || payload.message || 'B 站返回了错误。')
    }
    const list = Array.isArray(payload.data?.list) ? payload.data.list : []
    total = Number(payload.data?.count) || total
    for (const entry of list) {
      const bvid = typeof entry.bvid === 'string' ? entry.bvid : ''
      const aid = entry.aid ? String(entry.aid) : ''
      const videoUrl = bvid
        ? `https://www.bilibili.com/video/${bvid}`
        : aid
          ? `https://www.bilibili.com/video/av${aid}`
          : typeof entry.short_link === 'string'
            ? entry.short_link
            : ''
      if (!videoUrl || typeof entry.title !== 'string') continue
      items.push({
        bvid: bvid || aid,
        title: entry.title,
        url: videoUrl,
        duration: formatBilibiliDuration(entry.duration),
        owner: typeof entry.owner?.name === 'string' ? entry.owner.name : '',
        coverSource: normalizeBilibiliImageUrl(entry.pic),
      })
    }
    if (list.length === 0 || items.length >= total) break
  }
  await attachBilibiliCovers(items)
  return { items, total: total || items.length }
}

function extractIconCandidates(html, pageUrl) {
  const found = []
  const linkRe = /<link\b[^>]*>/gi
  let match

  while ((match = linkRe.exec(html))) {
    const tag = match[0]
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)
    if (!rel || !/\bicon\b/i.test(rel[1])) continue
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)
    if (!href) continue
    const size = tag.match(/\bsizes\s*=\s*["'](\d+)x\d+["']/i)
    try {
      found.push({
        url: new URL(href[1], pageUrl).toString(),
        size: size ? Number(size[1]) : 0,
      })
    } catch {
      // 忽略无法解析的 href。
    }
  }

  return found.sort((a, b) => b.size - a.size).map((item) => item.url)
}

async function fetchIconDataUrl(url) {
  const response = await fetchWithTimeout(url, 3000)
  if (!response.ok) return null

  const contentType = (response.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase()
  if (contentType.includes('text/html') || contentType.includes('application/xhtml')) return null

  const declaredLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(declaredLength) && declaredLength > 2_000_000) return null

  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length === 0 || buffer.length > 2_000_000) return null

  const head = buffer.subarray(0, 64).toString('utf8').trimStart().toLowerCase()
  if (head.startsWith('<!doctype') || head.startsWith('<html')) return null

  let extension = ''
  try {
    extension = (new URL(url).pathname.split('.').pop() || '').toLowerCase()
  } catch {
    // 无法解析扩展名时只依赖 content-type。
  }

  const mime = contentType.startsWith('image/') ? contentType : ICON_MIME[extension]
  if (!mime) return null

  return `data:${mime};base64,${buffer.toString('base64')}`
}

ipcMain.handle('desktop:fetchIcon', async (_event, rawUrl) => {
  if (typeof rawUrl !== 'string' || !isHttpUrl(rawUrl)) {
    return { ok: false, error: '只支持 http(s) 网址。' }
  }

  try {
    const pageUrl = rawUrl.trim()
    let finalUrl = pageUrl
    const candidates = []

    try {
      const page = await fetchWithTimeout(pageUrl, 5000)
      if (page.ok) {
        finalUrl = page.url || pageUrl
        const declaredLength = Number(page.headers.get('content-length'))
        if (!Number.isFinite(declaredLength) || declaredLength <= 1_500_000) {
          const html = (await page.text()).slice(0, 1_500_000)
          candidates.push(...extractIconCandidates(html, finalUrl))
        }
      }
    } catch {
      // 页面抓不到时仍尝试常见 favicon 路径。
    }

    const origin = new URL(finalUrl).origin
    candidates.push(
      `${origin}/favicon.ico`,
      `${origin}/favicon.png`,
      `${origin}/apple-touch-icon.png`,
    )

    const unique = [...new Set(candidates)].filter(isHttpUrl).slice(0, 8)
    const results = await Promise.allSettled(
      unique.map((candidate) => fetchIconDataUrl(candidate)),
    )
    for (const result of results) {
      if (result.status === 'fulfilled' && result.value) {
        return { ok: true, dataUrl: result.value }
      }
    }

    return { ok: false, error: '没有找到网站图标。' }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '无法获取网站图标。' }
  }
})

ipcMain.handle('desktop:setZoom', (_event, rawFactor) => {
  const factor = Number(rawFactor)
  if (!Number.isFinite(factor)) {
    return { ok: false, error: '缩放比例无效。' }
  }
  desiredZoomFactor = clampZoomFactor(factor)
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
    return { ok: false, error: '窗口还没有准备好。' }
  }
  try {
    scheduleZoomApply(0)
    return { ok: true, zoom: desiredZoomFactor }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '无法设置缩放。' }
  }
})

ipcMain.handle('desktop:getFileIcon', async (_event, rawPath) => {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') {
    return { ok: false, error: '应用路径为空。' }
  }

  const target = rawPath.trim()
  if (!path.isAbsolute(target)) {
    return { ok: false, error: '提取图标需要绝对路径。' }
  }
  if (!fs.existsSync(target)) {
    return { ok: false, error: '找不到这个应用，路径可能已经变了。' }
  }

  try {
    const candidates = target.toLowerCase().endsWith('.lnk')
      ? shortcutIconCandidates(target)
      : [target]

    for (const candidate of candidates) {
      const dataUrl = await fileIconDataUrl(candidate)
      if (dataUrl) return { ok: true, dataUrl }
    }

    return { ok: false, error: '这个文件没有可用图标。' }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '无法提取应用图标。' }
  }
})

ipcMain.handle('lanUpload:chooseDirectory', async () => {
  try {
    const directory = await chooseLanUploadDirectory('')
    if (!directory) return { ok: false, canceled: true }
    return { ok: true, directory }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '无法选择保存目录。',
    }
  }
})

ipcMain.handle('lanUpload:start', async (_event, rawOptions) => {
  const existing = lanUploadService.status()
  if (existing.running) return { ok: true, status: existing }

  const requested =
    rawOptions && typeof rawOptions.directory === 'string' ? rawOptions.directory.trim() : ''
  let directory = requested
  if (!isDirectoryPath(directory)) {
    directory = await chooseLanUploadDirectory(directory)
    if (!directory) return { ok: false, canceled: true }
  }

  try {
    const status = await lanUploadService.start(directory)
    return { ok: true, directory, status }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '无法启动局域网传输服务。',
    }
  }
})

ipcMain.handle('lanUpload:stop', async () => {
  try {
    return { ok: true, status: await lanUploadService.stop() }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '无法停止局域网传输服务。',
    }
  }
})

ipcMain.handle('lanUpload:status', () => {
  return { ok: true, status: lanUploadService.status() }
})

ipcMain.handle('bilibili:fetchWatchLater', async (_event, rawCookie) => {
  try {
    const result = await fetchBilibiliWatchLater(rawCookie)
    return { ok: true, ...result }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '无法读取 B 站稍后再看。',
    }
  }
})

ipcMain.handle('bilibili:loginAndFetch', async () => {
  try {
    const result = await loginBilibiliWatchLater()
    if (result.canceled) return { ok: false, canceled: true }
    return { ok: true, items: result.items, total: result.total }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '无法读取 B 站稍后再看。',
    }
  }
})

const hasLock = app.requestSingleInstanceLock()
if (!hasLock) {
  app.quit()
} else {
  app.setAppUserModelId(APP_ID)

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
