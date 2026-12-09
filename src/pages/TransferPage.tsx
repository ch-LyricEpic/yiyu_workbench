import { useEffect, useState } from 'react'
import {
  Check,
  Copy,
  FolderOpen,
  Loader2,
  Play,
  QrCode,
  ShieldCheck,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react'
import QRCode from 'qrcode'
import { PageHeader } from '../components/PageHeader'
import { STORE_KEYS, useStoredState } from '../core/storage'
import { toast } from '../core/toast'
import type { LanUploadEvent, LanUploadStatus, Settings } from '../core/types'
import { createSeedData } from '../data/seed'

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / Math.pow(1024, unit)
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function TransferPage() {
  const seed = createSeedData()
  const [settings, setSettings] = useStoredState<Settings>(STORE_KEYS.settings, seed.settings)
  const [status, setStatus] = useState<LanUploadStatus>({ running: false })
  const [qr, setQr] = useState('')
  const [qrFailed, setQrFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [recent, setRecent] = useState<LanUploadEvent[]>([])
  const desktop = window.yiyuDesktop
  const supported = Boolean(desktop?.startLanUpload)
  const directory = status.directory || settings.lanUploadDirectory

  useEffect(() => {
    if (!desktop?.getLanUploadStatus) return
    let active = true
    void desktop
      .getLanUploadStatus()
      .then((result) => {
        if (!active || !result.ok || !result.status) return
        setStatus(result.status)
        if (result.status.lastUpload) setRecent([result.status.lastUpload])
      })
      .catch(() => {})
    const unsubscribe = desktop.onLanUploadEvent?.((event) => {
      setRecent((current) => [event, ...current].slice(0, 6))
      toast(`已接收 ${event.name}`)
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [desktop])

  useEffect(() => {
    let active = true
    if (!status.running || !status.url) {
      setQr('')
      setQrFailed(false)
      return
    }
    setQrFailed(false)
    void QRCode.toDataURL(status.url, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#171512', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (active) setQr(dataUrl)
      })
      .catch(() => {
        if (active) {
          setQr('')
          setQrFailed(true)
        }
      })
    return () => {
      active = false
    }
  }, [status.running, status.url])

  const saveDirectory = (nextDirectory: string) => {
    setSettings((current) => ({ ...current, lanUploadDirectory: nextDirectory }))
  }

  const handleChooseDirectory = async () => {
    if (!desktop?.chooseLanUploadDirectory) return
    setError('')
    try {
      const result = await desktop.chooseLanUploadDirectory()
      if (result.ok && result.directory) {
        saveDirectory(result.directory)
        toast('保存目录已更新')
      } else if (result.error) {
        setError(result.error)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '无法选择保存目录。')
    }
  }

  const handleStart = async () => {
    if (!desktop?.startLanUpload) return
    setBusy(true)
    setError('')
    try {
      const result = await desktop.startLanUpload({ directory: settings.lanUploadDirectory })
      if (!result.ok) {
        if (!result.canceled) setError(result.error || '无法启动局域网传输服务。')
        return
      }
      if (result.directory) saveDirectory(result.directory)
      if (result.status) setStatus(result.status)
      toast('局域网传输已开启')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '无法启动局域网传输服务。')
    } finally {
      setBusy(false)
    }
  }

  const handleStop = async () => {
    if (!desktop?.stopLanUpload) return
    setBusy(true)
    setError('')
    try {
      const result = await desktop.stopLanUpload()
      if (!result.ok) {
        setError(result.error || '无法停止局域网传输服务。')
        return
      }
      setStatus(result.status ?? { running: false })
      toast('局域网传输已停止')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '无法停止局域网传输服务。')
    } finally {
      setBusy(false)
    }
  }

  const handleOpenDirectory = async () => {
    if (!desktop?.openPath || !directory) return
    const result = await desktop.openPath(directory)
    if (!result.ok) toast(result.error || '无法打开保存目录', 'info')
  }

  const handleCopyLink = async () => {
    if (!status.url) return
    try {
      await navigator.clipboard.writeText(status.url)
      toast('链接已复制')
    } catch {
      toast('复制失败，请手动选择链接。', 'info')
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Transfer"
        title="局域网传输"
        subtitle="让同一 Wi-Fi 下的手机或电脑，把文件直接传到这台电脑。"
      />

      {!supported ? (
        <section className="card transfer-unsupported">
          <span className="transfer-unsupported-icon">
            <WifiOff size={22} strokeWidth={1.6} />
          </span>
          <h2>局域网传输需要桌面版</h2>
          <p>当前运行在浏览器里，无法开启本机文件服务。请使用一隅的桌面应用。</p>
        </section>
      ) : (
        <>
          <section className="card transfer-service-card">
            <div className="transfer-service-head">
              <div className="transfer-service-title">
                <span className="transfer-service-icon">
                  <Wifi size={16} strokeWidth={1.8} />
                </span>
                <div>
                  <h2>文件接收服务</h2>
                  <p>
                    {status.running
                      ? '服务运行中，等待局域网设备上传。'
                      : '开启后会生成临时链接和访问密钥。'}
                  </p>
                </div>
              </div>
              <span className="transfer-state" data-running={status.running}>
                <span className="transfer-state-dot" />
                {status.running ? '运行中' : '未开启'}
              </span>
            </div>

            <div className="transfer-directory">
              <span className="transfer-directory-icon">
                <FolderOpen size={15} strokeWidth={1.8} />
              </span>
              <div className="transfer-directory-copy">
                <span>保存目录</span>
                <strong title={directory}>{directory || '尚未选择 · 启动时会弹窗选择'}</strong>
              </div>
              <div className="transfer-directory-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void handleChooseDirectory()}
                  disabled={busy || status.running}
                >
                  更改
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void handleOpenDirectory()}
                  disabled={!directory}
                >
                  打开
                </button>
              </div>
            </div>

            <div className="transfer-service-actions">
              {status.running ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void handleStop()}
                  disabled={busy}
                >
                  {busy ? <Loader2 className="spin" size={14} /> : <Square size={13} />}
                  停止服务
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleStart()}
                  disabled={busy}
                >
                  {busy ? <Loader2 className="spin" size={14} /> : <Play size={13} />}
                  开启接收
                </button>
              )}
              <span className="transfer-service-hint">
                {status.running
                  ? '停止后链接立即失效，正在上传的文件会中断。'
                  : '首次启动如出现防火墙提示，请允许专用网络访问。'}
              </span>
            </div>

            {error ? <p className="form-error">{error}</p> : null}
          </section>

          {status.running ? (
            <>
              {status.ip === '127.0.0.1' ? (
                <div className="transfer-warning">
                  <WifiOff size={15} strokeWidth={1.8} />
                  没有检测到局域网地址，请检查网络连接后重启服务。
                </div>
              ) : null}

              <div className="transfer-live-grid">
                <section className="card transfer-qr-card">
                  <div className="transfer-eyebrow">
                    <QrCode size={12} strokeWidth={1.8} />
                    手机扫码
                  </div>
                  <h2>扫码开始上传</h2>
                  <div className="transfer-qr">
                    {qr ? (
                      <img src={qr} alt="局域网文件上传二维码" />
                    ) : qrFailed ? (
                      <span className="transfer-qr-fallback">二维码生成失败，请使用下方链接</span>
                    ) : (
                      <Loader2 className="spin" size={24} strokeWidth={1.7} />
                    )}
                  </div>
                  <div className="transfer-link-row">
                    <input
                      readOnly
                      value={status.url ?? ''}
                      aria-label="局域网上传链接"
                      onFocus={(event) => event.currentTarget.select()}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void handleCopyLink()}
                      aria-label="复制上传链接"
                      title="复制链接"
                    >
                      <Copy size={14} strokeWidth={1.8} />
                    </button>
                  </div>
                  <p className="transfer-qr-note">
                    手机和电脑连接同一个 Wi-Fi，扫描二维码即可打开上传页。
                  </p>
                </section>

                <section className="card transfer-guide-card">
                  <div className="transfer-eyebrow">
                    <ShieldCheck size={12} strokeWidth={1.8} />
                    临时通道
                  </div>
                  <h2>三步完成</h2>
                  <ol className="transfer-steps">
                    <li>
                      <span>1</span>
                      <div>
                        <strong>连接同一网络</strong>
                        <p>确认手机和电脑连接在同一个 Wi-Fi。</p>
                      </div>
                    </li>
                    <li>
                      <span>2</span>
                      <div>
                        <strong>扫码或打开链接</strong>
                        <p>链接和二维码都包含本次服务的访问密钥。</p>
                      </div>
                    </li>
                    <li>
                      <span>3</span>
                      <div>
                        <strong>选择文件上传</strong>
                        <p>单个文件最大 5 GB，完成后直接保存到上面的目录。</p>
                      </div>
                    </li>
                  </ol>
                  <div className="transfer-security-note">
                    <ShieldCheck size={14} strokeWidth={1.8} />
                    <span>只把链接分享给信任的人；不用时及时停止服务。</span>
                  </div>
                </section>
              </div>

              {recent.length > 0 ? (
                <section className="card transfer-recent-card">
                  <div className="transfer-recent-head">
                    <h2>最近接收</h2>
                    <span>{recent.length} 个文件</span>
                  </div>
                  <ul className="transfer-recent-list">
                    {recent.map((event) => (
                      <li key={`${event.name}-${event.at}`}>
                        <span className="transfer-recent-check">
                          <Check size={11} strokeWidth={2.2} />
                        </span>
                        <span className="transfer-recent-name">{event.name}</span>
                        <span className="transfer-recent-meta">
                          {formatBytes(event.size)} · {formatTime(event.at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </div>
  )
}
