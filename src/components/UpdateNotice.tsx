import { useEffect, useRef, useState } from 'react'
import { hasPendingWrite } from '../database/connection'

// Only the window whose user accepts the update is reloaded.
export default function UpdateNotice() {
  const [worker, setWorker] = useState<ServiceWorker | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const accepting = useRef(false)
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    let active = true
    let registration: ServiceWorkerRegistration | undefined
    const inspect = () => {
      if (active && navigator.serviceWorker.controller && registration?.waiting) setWorker(registration.waiting)
    }
    const found = () => { registration?.installing?.addEventListener('statechange', inspect); inspect() }
    const check = () => { if (document.visibilityState === 'visible') void registration?.update().catch(() => {}) }
    const changed = () => {
      if (accepting.current) window.location.reload()
      else if (active) setWorker(null)
    }
    void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
      if (!active) return
      registration = reg
      reg.addEventListener('updatefound', found)
      found()
      check()
    }).catch(() => {})
    document.addEventListener('visibilitychange', check)
    navigator.serviceWorker.addEventListener('controllerchange', changed)
    return () => {
      active = false
      registration?.removeEventListener('updatefound', found)
      document.removeEventListener('visibilitychange', check)
      navigator.serviceWorker.removeEventListener('controllerchange', changed)
    }
  }, [])
  if (!worker) return null
  function update() {
    if (hasPendingWrite() || document.querySelector('form,dialog[open],[data-update-busy="true"]')) {
      setMessage('请先完成当前输入或取消编辑，再更新。')
      return
    }
    accepting.current = true
    setBusy(true)
    const channel = new MessageChannel()
    const finish = (notice: string) => {
      channel.port1.close()
      accepting.current = false
      setBusy(false)
      setMessage(notice)
    }
    const timer = window.setTimeout(() => finish('更新暂未完成，请重新打开应用后重试。'), 10000)
    channel.port1.onmessage = event => {
      if (event.data === 'other-windows') {
        clearTimeout(timer)
        finish('请先保存并关闭其他加减窗口，再立即更新。')
      }
    }
    try {
      worker?.postMessage('activate-update', [channel.port2])
    } catch {
      clearTimeout(timer)
      channel.port2.close()
      finish('暂时无法切换新版，请保存输入后重新打开应用。')
    }
  }
  return <aside className={'update-banner' + (busy ? ' updating' : '')} role="status">
    <span>{busy ? '正在切换新版…' : message || '发现新版本，更新后即可体验。'}</span>
    <button disabled={busy} onClick={update}>立即更新</button><button disabled={busy} onClick={() => { setWorker(null); setMessage('') }}>稍后更新</button>
  </aside>
}
