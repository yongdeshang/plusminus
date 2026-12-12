import { useEffect, useRef, useState } from 'react'
import { Download, FileCheck2, FileUp } from 'lucide-react'
import { exportLedgerBackup, mergeBackup, readRecoveryBackup, restoreBackup } from '../../database'
import type { Backup, LedgerData } from '../../types'
import { downloadFile, parseBackup } from '../../utils/backup'
import { SettingsHeader } from './SettingsHeader'
import { planMerge } from '../../utils/merge'
import Dialog from '../../components/Dialog'

export default function Restore({ data, onBack, notify }: { data: LedgerData; onBack: () => void; notify: (message: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [imported, setImported] = useState<{ name: string; backup: Backup } | null>(null)
  const [recovery, setRecovery] = useState<Backup | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [reviewed, setReviewed] = useState<LedgerData | null>(null)
  const plan = imported && mode === 'merge' ? planMerge(data, imported.backup) : null

  useEffect(() => {
    let active = true
    readRecoveryBackup().then(backup => {
      if (active) setRecovery(backup)
    }).catch(() => {
      if (active) setError('读取恢复前备份失败，请重新打开此页。')
    })
    return () => { active = false }
  }, [revision])

  async function readFile(file: File) {
    setBusy(true)
    setImported(null)
    setMode('merge')
    setReviewed(null)
    setError('')
    try {
      const backup = parseBackup(await file.text())
      setImported({ name: file.name, backup })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '无法读取此备份文件。')
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    if (!imported || busy) return
    setBusy(true)
    setError('')
    try {
      let message = '数据恢复完成，原有账本已备份'
      if (mode === 'merge') {
        const added = await mergeBackup(imported.backup)
        message = '合并完成，新增 ' + added.projects + ' 个项目、' + added.entries + ' 笔流水'
      } else {
        if (!reviewed) return
        await restoreBackup(imported.backup, reviewed)
      }
      setRevision(value => value + 1)
      setImported(null)
      notify(message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '恢复失败，请重试。')
    } finally {
      setReviewed(null)
      setBusy(false)
    }
  }

  function saveRecovery(backup: Backup) {
    try {
      downloadFile('加减-恢复前备份-' + backup.exportedAt.slice(0, 10) + '.json', JSON.stringify(backup, null, 2), 'application/json')
      notify('已导出恢复前备份')
    } catch {
      setError('下载失败，请重试。')
    }
  }

  return <>
    <SettingsHeader title="数据恢复" onBack={onBack} disabled={busy} />
    <section className="pm-set-section" data-update-busy={Boolean(imported) || busy}>
      <p className="pm-set-intro">选择由加减导出的 JSON 备份文件，恢复项目、流水和偏好设置。</p>
      <input ref={input} type="file" hidden accept=".json,application/json" aria-label="选择 JSON 备份文件" onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void readFile(file)
      }} />
      {!imported && <button type="button" className="pm-set-solid" disabled={busy} onClick={() => input.current?.click()}><FileUp />选择备份文件</button>}
      {imported && <div className="pm-set-review">
        <p className="pm-set-filename"><FileCheck2 />{imported.name}</p>
        <dl className="pm-set-dl">
          <div><dt>备份内容</dt><dd>{imported.backup.projects.length} 个项目 · {imported.backup.entries.length} 笔流水</dd></div>
          <div><dt>备份时间</dt><dd>{new Date(imported.backup.exportedAt).toLocaleString('zh-CN', {hour12:false})}</dd></div>
          <div><dt>当前账本</dt><dd>{data.projects.length} 个项目 · {data.entries.length} 笔流水</dd></div>
        </dl>
        <div className="restore-mode" role="group" aria-label="导入方式">
          <button type="button" aria-pressed={mode === 'merge'} onClick={() => setMode('merge')}>合并导入</button>
          <button type="button" aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>完整恢复</button>
        </div>
        {plan ? <>
          <p className="pm-set-help">可新增 {plan.projects.length} 个项目、{plan.entries.length} 笔流水。保留本机偏好和已有项目顺序，相同记录自动跳过。</p>
          {plan.orderDifferences > 0 && <p className="pm-set-help">{plan.orderDifferences} 个同编号项目的排序不同，将沿用本机顺序。</p>}
          {plan.conflicts.length > 0 && <details open><summary>发现 {plan.conflicts.length} 项内容冲突，合并已阻止</summary><ul className="restore-conflicts">{plan.conflicts.map((item,i) => <li key={i}>{item}</li>)}</ul></details>}
        </> : <p className="pm-set-help">完整恢复会替换所有项目、流水和偏好，包括财富目标。旧备份没有财富目标时将恢复为未设置。建议先将当前账本下载到独立位置。
          <button type="button" className="inline-action" onClick={() => void exportLedgerBackup().then(() => notify('已发起当前账本备份下载')).catch(() => setError('备份导出失败，请重试。'))}>备份当前账本</button></p>}
        <div className="pm-set-action-pair">
          <button type="button" className="pm-set-secondary" disabled={busy} onClick={() => setImported(null)}>取消</button>
          <button type="button" className="pm-set-solid" disabled={busy || Boolean(plan?.conflicts.length)} onClick={() => mode === 'replace' ? setReviewed(data) : void confirm()}>{mode === 'replace' ? '检查完整恢复' : '确认合并'}</button>
        </div>
      </div>}
      {error && <p role="alert" className="pm-set-error">{error}</p>}
    </section>
    {reviewed && imported && <Dialog title="替换当前账本？" onClose={() => { if (!busy) setReviewed(null) }}>
      <p>当前 {reviewed.projects.length} 个项目、{reviewed.entries.length} 笔流水将被备份文件中的内容替换。恢复前快照会保存在此设备。</p>
      <div className="pm-set-action-pair"><button className="btn" disabled={busy} onClick={() => setReviewed(null)}>取消</button><button className="btn btn-primary" disabled={busy} onClick={() => void confirm()}>确认恢复</button></div>
    </Dialog>}
    {recovery && <section className="pm-set-section">
      <h2 className="pm-set-subtitle">上次恢复前的备份</h2>
      <button type="button" className="pm-set-row" disabled={busy} onClick={() => saveRecovery(recovery)}>
        <Download /><span className="pm-set-row-label">下载原有数据</span>
        <span className="pm-set-meta">{recovery.entries.length} 笔流水</span>
      </button>
      <p className="pm-set-help">下次恢复时会替换此备份。</p>
    </section>}
  </>
}
