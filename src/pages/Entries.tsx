import { useMemo, useState } from 'react'
import { ReceiptText } from 'lucide-react'
import EntryRow from '../components/EntryRow'
import { ProjectMark } from '../components/ProjectAppearance'
import ProjectFilter from '../components/ProjectFilter'
import type { Entry, LedgerData } from '../types'
import { localDate } from '../utils/ledger'
import { projectStyleFor } from '../utils/projectStyles'
import EntryEditor from './EntryEditor'
import { SettingsHeader } from './settings/SettingsHeader'
import './Entries.css'

const dayLabel = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
const timeLabel = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export default function Entries({ data, onBack, notify }: {
  data: LedgerData
  onBack: () => void
  notify: (message: string) => void
}) {
  const params = new URLSearchParams(location.hash.split('?')[1])
  const [filterId, setFilterId] = useState(() => params.get('project') ?? '')
  const [range, setRange] = useState(() => {
    const start = params.get('start'), end = params.get('end')
    return start && end && start <= end ? {start,end} : null
  })
  const [editing, setEditing] = useState<Entry | null>(null)
  const projectsById = useMemo(() => new Map(data.projects.map(project => [project.id, project])), [data.projects])
  const projects = useMemo(() => [...data.projects].sort((a, b) => Number(a.archived) - Number(b.archived)), [data.projects])
  const missing = filterId && !projectsById.has(filterId) && data.entries.some(e => e.projectId === filterId)
  const selected = projectsById.get(filterId) ?? (missing ? {id:filterId,name:'未关联项目 · ' + filterId,archived:true,sortOrder:0,createdAt:''} : undefined)
  const selectedId = selected?.id
  const { days, count } = useMemo(() => {
    const days = new Map<string, Entry[]>()
    let count = 0
    // The ledger snapshot already uses newestFirst, including its tie breakers.
    for (const entry of data.entries) {
      if (selectedId && entry.projectId !== selectedId) continue
      const date = localDate(entry.occurredAt)
      if (range && (date < range.start || date > range.end)) continue
      const group = days.get(date)
      if (group) group.push(entry)
      else days.set(date, [entry])
      count++
    }
    return { days, count }
  }, [data.entries, selectedId, range])

  return (
    <main className="entries-page content-width inner-page">
      <header className="entries-header">
        <div className="pm-settings"><SettingsHeader title="全部流水" onBack={onBack} /></div>
        <ProjectFilter projects={missing && selected ? [...projects,selected] : projects} selected={selected} label="筛选流水项目" onChange={setFilterId} />
      </header>
      {range && <p className="entries-count">{range.start} 至 {range.end} <button className="inline-action" onClick={() => setRange(null)}>清除日期筛选</button></p>}
      <p className="entries-count" aria-live="polite">共 {count} 笔流水</p>
      {count === 0 && <div className="entries-empty"><ReceiptText size={22} /><p>暂无流水记录</p></div>}
      {Array.from(days, ([date, entries]) => (
        <section className="entries-day" key={date} aria-labelledby={'day-' + date}>
          <h2 id={'day-' + date}><time dateTime={date}>{dayLabel.format(new Date(entries[0].occurredAt))}</time></h2>
          <div className="recent-list">{entries.map(entry => (
            <EntryRow key={entry.id} entry={entry} name={projectsById.get(entry.projectId)?.name ?? '未关联项目 · ' + entry.projectId}
              icon={<ProjectMark value={projectStyleFor(data.appearance?.projects, entry.projectId)} />} onEdit={setEditing}>
              <time dateTime={entry.occurredAt}>{timeLabel.format(new Date(entry.occurredAt))}</time>
              {entry.note && ' · ' + entry.note}
            </EntryRow>
          ))}</div>
        </section>
      ))}
      {editing && <EntryEditor entry={editing} projects={data.projects} onClose={() => setEditing(null)}
        onComplete={message => { setEditing(null); notify(message) }} />}
    </main>
  )
}
