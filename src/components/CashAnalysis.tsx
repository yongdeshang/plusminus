import Wealth from './Wealth'
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react'
import type { DateRange, Entry, LedgerData } from '../types'
import { brandColors } from '../brand/icons'
import { ProjectMark } from './ProjectAppearance'
import { projectStyleFor } from '../utils/projectStyles'
import { formatAmount } from '../utils/ledger'
import { analysisDates } from '../utils/analysis'
import './CashAnalysis.css'

const titles = {month:'本月',lastMonth:'上月',year:'本年',all:'累计',custom:'区间'}
function dateRangeLabel(start: string, end: string) {
  const [y,m,d] = start.split('-').map(Number)
  const [ey,em,ed] = end.split('-').map(Number)
  const first = y+'年'+m+'月'+d+'日'
  return start===end ? first : first+' — '+(ey===y?'':ey+'年')+(ey===y && em===m?'':em+'月')+ed+'日'
}
const signed = (c:bigint) => (c<0n?'−¥':'¥')+formatAmount(c<0n?-c:c)

const orders = { default: '默认排序', net: '净额排序', income: '收入排序', expense: '支出排序' }
type Order = keyof typeof orders
type Row = { id: string; name: string; income: bigint; expense: bigint; net: bigint; archived: boolean }

function summarize(data: LedgerData, entries: Entry[]) {
  const rows = new Map<string, Row>(data.projects.map(p => [p.id, { ...p, income: 0n, expense: 0n, net: 0n }]))
  let income = 0n, expense = 0n, maximum = 0n
  for (const entry of entries) {
    const id = entry.projectId
    const row = rows.get(id) ?? { id, name: '未关联项目 · ' + id, archived: true, income: 0n, expense: 0n, net: 0n }
    const cents = BigInt(entry.amountCents)
    if (cents > 0n) { row.income += cents; income += cents }
    else { row.expense -= cents; expense -= cents }
    row.net += cents
    if (row.income > maximum) maximum = row.income
    if (row.expense > maximum) maximum = row.expense
    rows.set(id, row)
  }
  return { income, expense, maximum, rows: [...rows.values()].filter(row => !row.archived || row.income || row.expense) }
}

export default function CashAnalysis({entries,data,period,custom,today,children}: {
  entries: Entry[]; data: LedgerData; period: DateRange; custom: {start:string;end:string}; today:string; children:ReactNode
}) {
  const [order,setOrder] = useState<Order>('default')
  const stats = useMemo(() => summarize(data,entries), [data,entries])
  const {start,end} = analysisDates(entries,period,custom,today)
  const rows = order === 'default' ? stats.rows : [...stats.rows].sort((a,b) => a[order] > b[order] ? -1 : a[order] < b[order] ? 1 : 0)
  const brand = data.appearance?.brand ?? 'black'
  const accent = brand === 'black' || brand === 'white' ? 'var(--ink)' : brandColors[brand].base
  return <>
    <Wealth data={data}>
      <div className="cash-summary">
        <div className="summary-heading"><h3>收支概览</h3>{children}</div>
        <small>{period === 'all' && !entries.length ? '全部日期' : dateRangeLabel(start,end)}</small>
        <dl className="ledger-subtotals">
          <div><dt><ArrowDownLeft size={15}/>收入</dt><dd>¥{formatAmount(stats.income)}</dd></div>
          <div><dt><ArrowUpRight size={15}/>支出</dt><dd>¥{formatAmount(stats.expense)}</dd></div>
        </dl>
        <div className="summary-net"><small>{titles[period]}净额</small><strong className="ledger-net">{signed(stats.income-stats.expense)}</strong></div>
      </div>
    </Wealth>
    <section className="cash-analysis" aria-label="项目收支" style={{'--balance-accent':accent} as CSSProperties}>
      <header><h2>项目收支</h2><label className="cash-picker"><span>{orders[order]}</span><ChevronDown size={14}/>
        <select aria-label="项目排序" value={order} onChange={e=>setOrder(e.target.value as Order)}>
          {Object.entries(orders).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label></header>
      <div className="project-matrix">
      {rows.map(row => {
        const params = new URLSearchParams({project:row.id})
        if (period !== 'all') { params.set('start',start); params.set('end',end) }
        const width = (value: bigint) => (50 * Number(value) / Number(stats.maximum)) + '%'
        return <a className="balance-card" key={row.id} href={'#entries?' + params} onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            history.replaceState({...history.state, ledgerScroll: event.currentTarget.closest('.page-scroll')?.scrollTop || window.scrollY}, '')
            history.pushState({fromLedger:true}, '', event.currentTarget.href)
            window.dispatchEvent(new HashChangeEvent('hashchange'))
          }} data-empty={!row.income && !row.expense}>
          <span className="balance-title"><ProjectMark value={projectStyleFor(data.appearance?.projects,row.id)}/><b>{row.name}</b><ChevronRight size={14}/></span>
          <span className="balance-net"><strong>{row.net > 0n ? '+' : ''}{signed(row.net)}</strong></span>
          <span className="balance-track" aria-hidden="true">{row.expense > 0n && <i className="balance-out" style={{width:width(row.expense)}}/>}
            {row.income > 0n && <i className="balance-in" style={{width:width(row.income)}}/>}</span>
          <span className="balance-values"><span><small>支出</small>¥{formatAmount(row.expense)}</span><span><small>收入</small>¥{formatAmount(row.income)}</span></span>
        </a>
      })}
      {!rows.length && <p>暂无项目</p>}
    </div>
  </section>
  </>
}
