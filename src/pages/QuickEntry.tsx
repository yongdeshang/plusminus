import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import type { Entry, LedgerData } from '../types'
import './QuickEntry.css'
import { localDate } from '../utils/ledger'
import Calculator, { KeyboardHint } from '../components/Calculator'
import ProjectPicker from '../components/ProjectPicker'
import RecentEntries from '../components/RecentEntries'

export default function QuickEntry({ data, onSaved, onError, onAllEntries }: {
  data: LedgerData
  onSaved: (entry: Entry) => void
  onError: (msg: string) => void
  onAllEntries: () => void
}) {
  const [today, setToday] = useState(() => new Date())
  const [chosenDate, setChosenDate] = useState('')
  const date = chosenDate || localDate(today)
  const displayedDate = new Date(date + 'T12:00:00')
  useEffect(() => {
    const refresh = () => setToday(new Date())
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  const selected = data.projects.find(p => !p.archived && p.id === data.preferences.selectedProjectId)?.id ?? null
  return (
    <main className="home content-width">
      <div className="page-intro"><h1>记账</h1>
        <label className="today"><CalendarDays size={15} />
          <time dateTime={date}>{displayedDate.toLocaleDateString('zh-CN', {year:'numeric',month:'long',day:'numeric'})}<span> · {displayedDate.toLocaleDateString('zh-CN', {weekday:'long'})}</span></time>
          <input type="date" aria-label="记账日期" value={date} max="9999-12-31"
            onChange={event => setChosenDate(event.target.validity.valid ? event.target.value : '')} />
        </label>
      </div>
      <div className="workspace-grid">
        <div className="workspace-side">
          <ProjectPicker projects={data.projects} styles={data.appearance?.projects} selected={selected} onError={onError} />
          <RecentEntries data={data} notify={onError} onAllEntries={onAllEntries} />
        </div>
        <div className="calculator-column">
          <Calculator selected={selected} chosenDate={chosenDate} onSaved={entry => {
            setChosenDate('')
            setToday(new Date())
            onSaved(entry)
          }} onError={onError} />
          <KeyboardHint />
        </div>
      </div>
    </main>
  )
}
