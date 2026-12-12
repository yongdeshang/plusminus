import { useMemo, useState, type FormEvent } from 'react'
import { BookOpen, ChevronDown } from 'lucide-react'
import Dialog from '../components/Dialog'
import CashAnalysis from '../components/CashAnalysis'
import type { LedgerData } from '../types'
import { filterEntries, localDate } from '../utils/ledger'
import './Ledger.css'

const periods = [
  ['month', '本月'], ['lastMonth', '上月'], ['year', '本年'], ['all', '全部'], ['custom', '自定义'],
] as const
type Period = typeof periods[number][0]
type DateRange = { start: string; end: string }
function RangeDialog({ range, onClose, onApply }: {
  range: DateRange
  onClose: () => void
  onApply: (range: DateRange) => void
}) {
  const [start, setStart] = useState(range.start)
  const [end, setEnd] = useState(range.end)
  const valid = start && end && start <= end
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) onApply({ start, end })
  }
  return (
    <Dialog title="自定义日期范围" onClose={onClose}>
      <form className="ledger-form" onSubmit={apply}>
        <label>开始日期<input className="field" type="date" required value={start} max={end} onChange={e => setStart(e.target.value)} /></label>
        <label>结束日期<input className="field" type="date" required value={end} min={start} onChange={e => setEnd(e.target.value)} /></label>
        {start && end && start > end && <p className="ledger-field-help">结束日期须在开始日期当天或之后。</p>}
        <div className="ledger-form-actions">
          <button className="btn" type="button" onClick={onClose}>取消</button>
          <button className="btn btn-primary" type="submit" disabled={!valid}>应用筛选</button>
        </div>
      </form>
    </Dialog>
  )
}

export default function Ledger({ data }: { data: LedgerData }) {
  const [period, setPeriod] = useState<Period>('month')
  const today = localDate()
  const [custom, setCustom] = useState<DateRange>(() => ({ start: today.slice(0, 8) + '01', end: today }))
  const [rangeDialog, setRangeDialog] = useState(false)
  const filtered = useMemo(
    () => filterEntries(data.entries, period, custom.start, custom.end, new Date(`${today}T12:00:00`)),
    [data.entries, period, custom, today],
  )
  return (
    <div className="ledger-page">
      <header className="ledger-page-header">
        <div className="ledger-title"><BookOpen size={24}/><h1>账本</h1></div>
      </header>
      <CashAnalysis entries={filtered} data={data} period={period} custom={custom} today={today}>
        <label className="cash-picker">
          <span>{periods.find(([key]) => key === period)?.[1]}</span><ChevronDown size={14} />
          <select aria-label="时间筛选" value={period === 'custom' ? '' : period} onChange={event => {
            const next = event.target.value as Period
            if (next === 'custom') setRangeDialog(true)
            else setPeriod(next)
          }}>
            {period === 'custom' && <option hidden disabled value="">自定义</option>}
            {periods.map(([key,name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
      </CashAnalysis>
      {rangeDialog && <RangeDialog range={custom} onClose={() => setRangeDialog(false)} onApply={range => {
        setCustom(range)
        setPeriod('custom')
        setRangeDialog(false)
      }} />}
    </div>
  )
}
