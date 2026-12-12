import { useEffect, useState } from 'react'

import { requestStorageProtection } from '../utils/storage'

export default function StorageProtection() {
  const [state, setState] = useState<'unknown' | 'best-effort' | 'persistent' | 'unavailable'>('unknown')
  useEffect(() => {
    if (navigator.storage?.persisted) void navigator.storage.persisted().then(ok => setState(ok ? 'persistent' : 'best-effort')).catch(() => setState('unavailable'))
  }, [])
  if (state === 'persistent' || state === 'unavailable' || !navigator.storage?.persist) {
    return <div className="pm-set-row"><span className="pm-set-row-label">存储保护</span>
      <span className="pm-set-meta">{state === 'persistent' ? '已获持久存储' : '浏览器管理'}</span></div>
  }
  return <div className="pm-set-row"><span className="pm-set-row-label">存储保护</span>
    <button type="button" className="pm-set-meta storage-request" onClick={async () => {
    try { setState(await requestStorageProtection() ? 'persistent' : 'unavailable') } catch { setState('unavailable') }
  }}>申请持久存储</button></div>
}
