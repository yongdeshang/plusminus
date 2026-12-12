import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, CircleHelp, FileSpreadsheet, Folders, Monitor, Moon, Palette, Sun } from 'lucide-react'
import { exportLedgerBackup, readLedger, setBackupReminders, setTheme } from '../database'
import type { LedgerData, Theme } from '../types'
import { downloadFile, toCsv } from '../utils/backup'
import { appVersion } from '../version'
import { localDate } from '../utils/ledger'
import ProjectManagement from './settings/ProjectManagement'
import Restore from './settings/Restore'
import { SettingsHeader } from './settings/SettingsHeader'
import BrandChooser from './settings/BrandChooser'
import StorageProtection from '../components/StorageProtection'
import { BrandMark } from '../components/Brand'
import { brandColors, defaultBrand } from '../brand/icons'
import './settings/settings.css'

type Page = 'main' | 'projects' | 'appearance' | 'restore' | 'about'

const themes: { value: Theme; title: string; icon: LucideIcon }[] = [
  { value: 'system', title: '跟随系统', icon: Monitor },
  { value: 'light', title: '浅色', icon: Sun },
  { value: 'dark', title: '深色', icon: Moon },
]

function Row({ icon: Icon, label, value, onClick }: { icon: LucideIcon; label: string; value?: string; onClick: () => void }) {
  return <button type="button" className="pm-set-row" onClick={onClick}>
    <Icon aria-hidden="true" /><span className="pm-set-row-label">{label}</span>
    {value && <span className="pm-set-meta">{value}</span>}
    <ChevronRight className="pm-set-chevron" aria-hidden="true" />
  </button>
}

function Group({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return <section aria-label={title}>
    <h2 className="pm-set-subtitle">{title}</h2>
    <div className="settings-list">{children}</div>
    {note && <p className="settings-note">{note}</p>}
  </section>
}

export default function Settings({ data, onBack, initialPage }: { data: LedgerData; onBack: () => void; initialPage: 'projects' | 'main' }) {
  const [page, setPage] = useState<Page>(initialPage)
  const [notice, setNotice] = useState<{ text: string } | null>(null)
  const [themePending, setThemePending] = useState(false)
  const brand = data.appearance?.brand ?? defaultBrand

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4200)
    return () => window.clearTimeout(timer)
  }, [notice])

  function notify(message: string) { setNotice({ text: message }) }
  function back() { if (initialPage === 'projects') onBack(); else setPage('main') }
  async function exportData(format: 'json' | 'csv') {
    try {
      const date = localDate()
      if (format === 'json') {
        await exportLedgerBackup()
        notify('已发起 JSON 下载，请将文件保存在独立设备或个人网盘。')
      } else {
        downloadFile(`加减-流水-${date}.csv`, toCsv(await readLedger()), 'text/csv;charset=utf-8')
        notify('已导出 CSV 流水')
      }
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : '导出失败，请重试。')
    }
  }

  async function chooseTheme(theme: Theme) {
    if (themePending || theme === data.preferences.theme) return
    setThemePending(true)
    try {
      await setTheme(theme)
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : '外观设置保存失败，请重试。')
    } finally {
      setThemePending(false)
    }
  }

  return <main className={'pm-settings' + (page === 'appearance' ? ' appearance-page' : '')}>
    {page === 'main' && <>
      <SettingsHeader title="设置" onBack={onBack} />
      <div className="settings-groups">
        <Group title="偏好设置">
          <Row icon={Folders} label="项目管理" value={`${data.projects.filter(project => !project.archived).length} 个项目`} onClick={() => setPage('projects')} />
          <Row icon={Palette} label="外观与个性化" value={brandColors[brand].name} onClick={() => setPage('appearance')} />
        </Group>
        <Group title="存储状态">
          <div className="pm-set-row"><span className="pm-set-row-label">本地存储</span><span className="pm-set-meta">{data.projects.length} 个项目 · {data.entries.length} 笔流水</span></div>
          <StorageProtection/>
          <div className="pm-set-row"><span className="pm-set-row-label">最近备份</span><span className="pm-set-meta">{data.lastBackupAt ? new Date(data.lastBackupAt).toLocaleString('zh-CN', {hour12:false}) : '尚无本机下载记录'}</span></div>
        </Group>
        <Group title="数据与备份" note="JSON 用于迁移与恢复，CSV 用于表格分析。建议定期备份数据。">
          <Row icon={ArrowDownToLine} label="数据备份" value="完整 JSON" onClick={() => void exportData('json')} />
          <Row icon={ArrowUpFromLine} label="数据恢复" onClick={() => setPage('restore')} />
          <Row icon={FileSpreadsheet} label="CSV 导出" value="表格明细" onClick={() => void exportData('csv')} />
          <label className="pm-set-row"><span className="pm-set-row-label">每 30 天提醒备份</span><input className="backup-check" type="checkbox" role="switch" checked={data.preferences.backupReminders !== false} onChange={e => void setBackupReminders(e.target.checked).catch(() => notify('提醒设置保存失败'))} /></label>
        </Group>
        <Group title="关于应用"><Row icon={CircleHelp} label="关于加减" value={'V' + appVersion} onClick={() => setPage('about')} /></Group>
      </div>
    </>}
    {page === 'projects' && <ProjectManagement projects={data.projects} occupied={new Set(data.entries.map(e => e.projectId))} styles={data.appearance?.projects} onBack={back} notify={notify} />}
    {page === 'restore' && <Restore data={data} onBack={back} notify={notify} />}
    {page === 'appearance' && <>
      <SettingsHeader title="外观与个性化" onBack={back} />
      <BrandChooser color={brand} notify={notify} />
      <section className="theme-choices" aria-label="外观模式">
        <h2>界面主题</h2>
        <div>{themes.map(({ value, title, icon: Icon }) => <button type="button" key={value} aria-pressed={data.preferences.theme === value} onClick={() => void chooseTheme(value)} disabled={themePending}>
          <Icon size={16} /><span>{title}</span>
        </button>)}</div>
      </section>
    </>}
    {page === 'about' && <>
      <SettingsHeader title="关于加减" onBack={back} />
      <div className="pm-set-about">
        <BrandMark color={brand} />
        <h2>加减 <span>PlusMinus</span></h2>
        <p>记账，不过是一加一减。</p>
      </div>
      <dl className="pm-set-dl">
        <div><dt>当前版本</dt><dd>Version {appVersion}</dd></div>
        <div><dt>数据存储</dt><dd>此设备</dd></div>
      </dl>
    </>}
    {notice && <div role="status" className="pm-set-notice">{notice.text}</div>}
  </main>
}
