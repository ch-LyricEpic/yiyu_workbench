import { useEffect, useState } from 'react'
import { DownloadCloud, KeyRound, ShieldCheck } from 'lucide-react'
import type { BilibiliWatchLaterItem } from '../core/types'
import { Modal } from './Modal'

interface BilibiliImportDialogProps {
  open: boolean
  onClose: () => void
  onImport: (items: BilibiliWatchLaterItem[]) => void
}

export function BilibiliImportDialog({ open, onClose, onImport }: BilibiliImportDialogProps) {
  const [cookie, setCookie] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'login' | 'manual'>('login')
  const desktop = window.yiyuDesktop
  const loginSupported = Boolean(desktop?.loginBilibiliWatchLater)
  const manualSupported = Boolean(desktop?.fetchBilibiliWatchLater)
  const supported = loginSupported || manualSupported

  useEffect(() => {
    if (!open) return
    setCookie('')
    setError('')
    setBusy(false)
    setMode(loginSupported ? 'login' : 'manual')
  }, [open, loginSupported])

  const finishImport = (items: BilibiliWatchLaterItem[] | undefined) => {
    onImport(items ?? [])
    onClose()
  }

  const handleLogin = async () => {
    if (!desktop?.loginBilibiliWatchLater) {
      setError('应用内登录需要桌面版。')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await desktop.loginBilibiliWatchLater()
      if (result.canceled) return
      if (!result.ok) {
        setError(result.error || '无法读取 B 站稍后再看。')
        return
      }
      finishImport(result.items)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '无法读取 B 站稍后再看。')
    } finally {
      setBusy(false)
    }
  }

  const handleManualImport = async () => {
    if (!desktop?.fetchBilibiliWatchLater) {
      setError('导入 B 站稍后再看需要桌面版。')
      return
    }
    if (!cookie.trim()) {
      setError('请先粘贴 B 站 Cookie。')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await desktop.fetchBilibiliWatchLater(cookie)
      if (!result.ok) {
        setError(result.error || '无法读取 B 站稍后再看。')
        return
      }
      finishImport(result.items)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '无法读取 B 站稍后再看。')
    } finally {
      setBusy(false)
    }
  }

  const handlePrimary = () => {
    if (mode === 'login') void handleLogin()
    else void handleManualImport()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="导入 B 站稍后再看"
      subtitle="登录一次，之后可以直接读取账号里的「稍后再看」。"
      size="md"
      footerSpread
      footer={
        <>
          <span className="field-hint">
            {mode === 'login'
              ? '登录状态会保存在本机，下次无需重复扫码。'
              : 'Cookie 只在本次请求中使用，不会保存。'}
          </span>
          <div className="folder-dialog-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handlePrimary}
              disabled={busy || !supported || (mode === 'manual' && !cookie.trim())}
            >
              {busy
                ? '读取中…'
                : mode === 'login'
                  ? '登录并导入'
                  : '读取并导入'}
            </button>
          </div>
        </>
      }
    >
      <div className="bilibili-import">
        <div className="bilibili-import-intro">
          <span className="bilibili-import-icon">
            <DownloadCloud size={17} strokeWidth={1.8} />
          </span>
          <div>
            <strong>从 bilibili.com 读取</strong>
            <p>只读取你账号下的稍后再看列表；封面会压缩后保存在本地，再次导入可补全旧视频。</p>
          </div>
        </div>

        {mode === 'login' ? (
          <>
            <div className="bilibili-login-panel">
              <div className="bilibili-login-mark">
                <DownloadCloud size={20} strokeWidth={1.7} />
              </div>
              <div>
                <strong>使用 B 站账号登录</strong>
                <p>
                  点击下方「登录并导入」，会打开 B 站登录窗口。用手机扫码或账号密码登录后，
                  一隅会自动读取稍后再看和封面并关闭窗口。
                </p>
              </div>
            </div>
            <div className="bilibili-import-help">
              <div>
                <span>1</span>
                点击「登录并导入」。
              </div>
              <div>
                <span>2</span>
                在弹出的窗口里用 B 站 App 扫码，或使用账号密码登录。
              </div>
              <div>
                <span>3</span>
                登录成功后会自动导入，封面也会一起保存；视频较多时需要稍等。
              </div>
            </div>
            <button
              type="button"
              className="bilibili-mode-link"
              onClick={() => {
                setMode('manual')
                setError('')
              }}
              disabled={!manualSupported}
            >
              <KeyRound size={12} strokeWidth={1.8} />
              无法使用登录窗口？手动粘贴 Cookie
            </button>
          </>
        ) : (
          <>
            <div className="bilibili-import-help">
              <div>
                <span>1</span>
                在浏览器打开 bilibili.com 并登录账号。
              </div>
              <div>
                <span>2</span>
                按 F12 打开开发者工具，在 Application / 应用 → Cookies → bilibili.com
                中找到 <code>SESSDATA</code>，复制它的值，或者复制整段 Cookie。
              </div>
              <div>
                <span>3</span>
                粘贴到下面，点击「读取并导入」。
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="bilibili-cookie">
                B 站 Cookie
              </label>
              <textarea
                id="bilibili-cookie"
                className="textarea"
                data-autofocus
                rows={4}
                value={cookie}
                onChange={(event) => {
                  setCookie(event.target.value)
                  if (error) setError('')
                }}
                placeholder="SESSDATA=... 或完整 Cookie"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
            <button
              type="button"
              className="bilibili-mode-link"
              onClick={() => {
                setMode('login')
                setError('')
              }}
              disabled={!loginSupported}
            >
              返回应用内登录
            </button>
          </>
        )}

        {error ? <p className="form-error">{error}</p> : null}

        <div className="bilibili-security-note">
          <ShieldCheck size={14} strokeWidth={1.8} />
          <span>
            {mode === 'login'
              ? '登录状态只保存在这台电脑的一隅里，不会上传到其他服务。'
              : 'Cookie 等同于登录凭证，请只在自己的电脑上使用；一隅不会保存它，也不会发送到 B 站以外的地址。'}
          </span>
        </div>
      </div>
    </Modal>
  )
}
