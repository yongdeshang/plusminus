import { useState } from 'react'
import type { LedgerData } from '../types'
import { deferBackupReminder, exportLedgerBackup, setBackupReminders } from '../database'

export default function BackupReminder({ data }: { data: LedgerData }) {
  const [openedAt] = useState(Date.now)
  const [error, setError] = useState('')
  if (!data.projects.length || data.preferences.backupReminders === false) return null
  const firstProject = data.projects.reduce((first, p) => p.createdAt < first ? p.createdAt : first, data.projects[0].createdAt)
  const since = Math.max(Date.parse(data.lastBackupAt ?? firstProject), Date.parse(data.reminderDeferredAt ?? firstProject))
  if (openedAt - since < 30 * 86400000) return null
  const act = (action: Promise<unknown>) => { void action.catch(() => setError('操作未完成，请重试。')) }
  return <aside className="backup-banner content-width" aria-label="备份提醒">
    <span>{error || '该备份账本了。请将 JSON 保存在独立设备或个人网盘。'}</span>
    <button onClick={() => act(exportLedgerBackup())}>立即备份</button><button onClick={() => act(deferBackupReminder())}>30 天后提醒</button>
    <button onClick={() => act(setBackupReminders(false))}>关闭提醒</button>
  </aside>
}
