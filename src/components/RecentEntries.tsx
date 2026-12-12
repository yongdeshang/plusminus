import { useState } from 'react'
import EntryEditor from '../pages/EntryEditor'
import EntryRow from './EntryRow'
import { ArrowDownLeft, ArrowUpRight, Clock3, ReceiptText } from 'lucide-react'
import type { Entry, LedgerData } from '../types'

export default function RecentEntries({ data, notify, onAllEntries }: {
  data: LedgerData
  notify: (message: string) => void
  onAllEntries: () => void
}) {
  const [editing,setEditing] = useState<Entry|null>(null)
  const recent = data.entries.slice(0, 5)
  return (
    <section className="recent-section">
      <div className="side-heading"><h2><Clock3 />最近流水</h2><button className="text-action" onClick={onAllEntries}>全部流水<ArrowUpRight size={14} /></button></div>
      {recent.length ? <div className="recent-list">{recent.map(entry => (
        <EntryRow key={entry.id} entry={entry} name={data.projects.find(project => project.id === entry.projectId)?.name ?? ''}
          icon={entry.amountCents > 0 ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />} onEdit={setEditing}>
          <time dateTime={entry.occurredAt}>{new Date(entry.occurredAt).toLocaleString('zh-CN', {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}</time>
        </EntryRow>
      ))}</div> : <div className="recent-empty"><ReceiptText size={21} strokeWidth={1.45} /><span>还没有流水</span><small>记下的收支会出现在这里</small></div>}
      {editing && <EntryEditor entry={editing} projects={data.projects} onClose={() => setEditing(null)} onComplete={message => {setEditing(null);notify(message)}}/>}
    </section>
  )
}
