const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024
const MAX_UPLOAD_LABEL = '5 GB'
const PAGE_PATH = path.join(__dirname, 'lan-upload.html')

let pageTemplate = null

function getLanAddress() {
  const candidates = []
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    const lowerName = name.toLowerCase()
    for (const address of addresses || []) {
      if (address.family !== 'IPv4' && address.family !== 4) continue
      if (address.internal || address.address.startsWith('169.254.')) continue
      let score = 1
      if (address.address.startsWith('192.168.')) score += 4
      else if (address.address.startsWith('10.')) score += 4
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(address.address)) score += 3
      if (/wi-?fi|wlan|wireless|ethernet|以太网|无线/.test(lowerName)) score += 2
      if (/vmware|virtualbox|vbox|docker|vethernet|wsl|tailscale|zerotier|vpn/.test(lowerName)) {
        score -= 3
      }
      candidates.push({ address: address.address, score })
    }
  }
  candidates.sort((a, b) => b.score - a.score)
  return candidates[0]?.address || '127.0.0.1'
}

function getPageTemplate() {
  if (pageTemplate === null) {
    pageTemplate = fs.readFileSync(PAGE_PATH, 'utf8')
  }
  return pageTemplate
}

function renderPage(key) {
  return getPageTemplate()
    .split('__ACCESS_KEY__')
    .join(key)
    .split('__MAX_BYTES__')
    .join(String(MAX_UPLOAD_BYTES))
    .split('__MAX_LABEL__')
    .join(MAX_UPLOAD_LABEL)
}

function invalidKeyPage() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>链接无效 · 一隅</title>
<style>
  :root{color-scheme:light dark;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f5f3ee;color:#151515}
  .box{max-width:420px;width:100%;padding:28px;border:1px solid rgba(0,0,0,.08);border-radius:20px;background:#fff;box-shadow:0 18px 50px rgba(32,27,18,.08)}
  .mark{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:#171717;color:#fff;font-weight:700}
  h1{margin:18px 0 8px;font-size:22px}
  p{margin:0;color:#67635c;font-size:14px;line-height:1.7}
  @media (prefers-color-scheme:dark){body{background:#141414;color:#f5f5f5}.box{background:#1d1d1d;border-color:rgba(255,255,255,.1)}p{color:#aaa59d}}
</style>
</head>
<body><main class="box"><div class="mark">隅</div><h1>这个链接无效</h1><p>访问密钥不正确，或者局域网传输服务已经停止。请在一隅中重新开启服务并扫描新的二维码。</p></main></body>
</html>`
}

function sendJson(res, status, payload) {
  if (res.writableEnded) return
  const body = JSON.stringify(payload)
  try {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(body)
  } catch {
    try {
      res.destroy()
    } catch {
      // Ignore a socket that has already gone away.
    }
  }
}

function sendHtml(res, status, body) {
  if (res.writableEnded) return
  try {
    res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'",
    })
    res.end(body)
  } catch {
    try {
      res.destroy()
    } catch {
      // Ignore a socket that has already gone away.
    }
  }
}

function keysMatch(candidate, key) {
  const left = Buffer.from(String(candidate || ''))
  const right = Buffer.from(key)
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

function ensureDirectory(directory) {
  if (typeof directory !== 'string' || directory.trim() === '') {
    throw new Error('请选择文件保存目录。')
  }
  const resolved = path.resolve(directory.trim())
  fs.mkdirSync(resolved, { recursive: true })
  if (!fs.statSync(resolved).isDirectory()) {
    throw new Error('保存路径不是文件夹。')
  }
  fs.accessSync(resolved, fs.constants.W_OK)
  return resolved
}

function sanitizeFileName(rawName) {
  let decoded = String(Array.isArray(rawName) ? rawName[0] : rawName || '')
  try {
    decoded = decodeURIComponent(decoded)
  } catch {
    // Keep the original header value if it is not valid percent encoding.
  }
  let name = path
    .basename(decoded)
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
  if (!name || name === '.' || name === '..') return ''
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(name)) {
    name = `file-${name}`
  }
  return name.slice(0, 180)
}

function uniqueTargetPath(directory, name) {
  const extension = path.extname(name)
  const stem = name.slice(0, name.length - extension.length) || name
  let candidate = path.join(directory, name)
  let index = 1
  while (fs.existsSync(candidate)) {
    candidate = path.join(directory, `${stem} (${index})${extension}`)
    index += 1
    if (index > 9999) throw new Error('同名文件过多，无法保存。')
  }
  return candidate
}

function handleUpload(req, res, current) {
  if (current.activeUpload) {
    sendJson(res, 409, { ok: false, error: '已经有一个文件正在上传，请稍后再试。' })
    return
  }

  const name = sanitizeFileName(req.headers['x-file-name'])
  if (!name) {
    sendJson(res, 400, { ok: false, error: '缺少有效的文件名。' })
    return
  }

  const declaredLength =
    req.headers['content-length'] === undefined ? NaN : Number(req.headers['content-length'])
  if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BYTES) {
    sendJson(res, 413, { ok: false, error: `单个文件不能超过 ${MAX_UPLOAD_LABEL}。` })
    req.destroy()
    return
  }
  if (Number.isFinite(declaredLength) && declaredLength <= 0) {
    sendJson(res, 400, { ok: false, error: '不能上传空文件。' })
    req.destroy()
    return
  }

  const tempPath = path.join(
    current.directory,
    `.yiyu-upload-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.part`,
  )
  let received = 0
  let settled = false
  let writeStream = null
  const upload = { name, tempPath, writeStream: null, startedAt: new Date().toISOString() }
  current.activeUpload = upload

  const fail = (status, message) => {
    if (settled) return
    settled = true
    if (current.activeUpload === upload) current.activeUpload = null
    try {
      writeStream?.destroy()
    } catch {
      // The stream may already be closed.
    }
    fs.rm(tempPath, { force: true }, () => {})
    if (!res.writableEnded) {
      sendJson(res, status, { ok: false, error: message })
    }
  }

  try {
    writeStream = fs.createWriteStream(tempPath, { flags: 'wx' })
    upload.writeStream = writeStream
  } catch {
    fail(500, '无法在保存目录中创建文件。')
    return
  }

  req.on('data', (chunk) => {
    received += chunk.length
    if (received > MAX_UPLOAD_BYTES) {
      fail(413, `单个文件不能超过 ${MAX_UPLOAD_LABEL}。`)
      req.destroy()
    }
  })
  req.on('aborted', () => fail(499, '上传已经中断。'))
  req.on('error', () => fail(500, '读取上传内容失败。'))

  writeStream.on('error', () => fail(500, '写入文件失败，请检查磁盘空间。'))
  writeStream.on('finish', () => {
    writeStream.close(() => {
      if (settled) return
      let target = ''
      try {
        target = uniqueTargetPath(current.directory, name)
        fs.renameSync(tempPath, target)
      } catch {
        fail(500, '保存文件失败，请检查磁盘空间或目录权限。')
        return
      }
      settled = true
      if (current.activeUpload === upload) current.activeUpload = null
      const savedName = path.basename(target)
      const event = {
        type: 'uploaded',
        name: savedName,
        size: received,
        at: new Date().toISOString(),
      }
      current.lastUpload = event
      if (typeof current.onEvent === 'function') {
        try {
          current.onEvent(event)
        } catch {
          // A renderer failure must not break the upload response.
        }
      }
      sendJson(res, 200, { ok: true, name: savedName, size: received })
    })
  })

  req.pipe(writeStream)
}

function handleRequest(req, res, current) {
  let requestUrl
  try {
    requestUrl = new URL(req.url || '/', 'http://127.0.0.1')
  } catch {
    sendJson(res, 400, { ok: false, error: '请求地址无效。' })
    return
  }

  if (req.method === 'GET' && requestUrl.pathname === '/favicon.ico') {
    res.writeHead(204)
    res.end()
    return
  }

  if (!keysMatch(requestUrl.searchParams.get('key'), current.key)) {
    if (requestUrl.pathname === '/upload') {
      sendJson(res, 403, { ok: false, error: '访问密钥无效。' })
    } else {
      sendHtml(res, 403, invalidKeyPage())
    }
    return
  }

  if (req.method === 'GET' && (requestUrl.pathname === '/' || requestUrl.pathname === '/index.html')) {
    try {
      sendHtml(res, 200, renderPage(current.key))
    } catch {
      sendHtml(
        res,
        500,
        '<!doctype html><meta charset="utf-8"><title>服务不可用</title><p>上传页面缺失，请重新安装一隅。</p>',
      )
    }
    return
  }

  if (req.method === 'POST' && requestUrl.pathname === '/upload') {
    handleUpload(req, res, current)
    return
  }

  sendJson(res, 404, { ok: false, error: '没有找到这个页面。' })
}

function createLanUploadService({ onEvent } = {}) {
  let session = null

  function status() {
    if (!session) return { running: false }
    return {
      running: true,
      directory: session.directory,
      url: session.url,
      ip: session.ip,
      port: session.port,
      startedAt: session.startedAt,
      lastUpload: session.lastUpload,
    }
  }

  async function start(directory) {
    if (session) return status()
    const folder = ensureDirectory(directory)
    const key = crypto.randomBytes(24).toString('base64url')
    const next = {
      key,
      directory: folder,
      ip: '',
      port: 0,
      url: '',
      startedAt: new Date().toISOString(),
      activeUpload: null,
      lastUpload: null,
      onEvent,
    }
    const server = http.createServer((req, res) => handleRequest(req, res, next))
    server.requestTimeout = 0
    server.headersTimeout = 0
    server.timeout = 0
    next.server = server
    session = next

    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          server.removeListener('listening', onListening)
          reject(error)
        }
        const onListening = () => {
          server.removeListener('error', onError)
          resolve()
        }
        server.once('error', onError)
        server.once('listening', onListening)
        server.listen(0, '0.0.0.0')
      })
    } catch (error) {
      session = null
      try {
        server.close()
      } catch {
        // The server never started.
      }
      throw error
    }

    server.on('error', () => {})
    const address = server.address()
    next.port = address && typeof address === 'object' ? address.port : 0
    next.ip = getLanAddress()
    next.url = `http://${next.ip}:${next.port}/?key=${encodeURIComponent(key)}`
    return status()
  }

  async function stop() {
    const current = session
    if (!current) return { running: false }
    session = null
    if (current.activeUpload) {
      try {
        current.activeUpload.writeStream?.destroy()
      } catch {
        // The stream may already be closed.
      }
      fs.rm(current.activeUpload.tempPath, { force: true }, () => {})
      current.activeUpload = null
    }
    try {
      current.server.close()
    } catch {
      // The server may already be closed.
    }
    try {
      current.server.closeAllConnections?.()
    } catch {
      // Older Node versions do not provide this helper.
    }
    await new Promise((resolve) => {
      let finished = false
      const finish = () => {
        if (finished) return
        finished = true
        resolve()
      }
      const timer = setTimeout(finish, 1500)
      try {
        current.server.close(finish)
      } catch {
        clearTimeout(timer)
        finish()
        return
      }
      timer.unref?.()
    })
    return { running: false }
  }

  return { start, stop, status, MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL }
}

module.exports = { createLanUploadService, MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL }
