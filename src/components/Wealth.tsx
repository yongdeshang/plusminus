import { useState, type CSSProperties, type FormEvent } from 'react'
import { Eye, EyeOff, SlidersHorizontal } from 'lucide-react'
import type { LedgerData, WealthGoal } from '../types'
import { brandColors } from '../brand/icons'
import { updateWealth } from '../database'
import { formatAmount, localDate } from '../utils/ledger'
import { parseCents, stages, wealthBalance } from '../utils/wealth'
import Dialog from './Dialog'
import './Wealth.css'

const money = (n: number | bigint) => (n < 0 ? '−¥' : '¥') + formatAmount(n < 0 ? -n : n)
const inputAmount = (n: number) => formatAmount(n).replaceAll(',', '').replace('−', '-')
const stageName = (n: number) => stages.includes(n) ? n / 1000000 + '万' : '自定义'
const stageDescriptions = ['积累起步','初步积累','稳步积累','持续增长','百万里程碑','财富进阶','深度积累','长期目标']

function GoalForm({ data, close }: { data: LedgerData; close: () => void }) {
  const goal = data.preferences.wealth
  const earliest = data.entries.reduce((day, e) => {
    const d = localDate(e.occurredAt)
    return !day || d < day ? d : day
  }, '')
  const [target, setTarget] = useState(goal ? inputAmount(goal.target) : '')
  const [initial, setInitial] = useState(inputAmount(goal?.initial ?? 0))
  const [start, setStart] = useState(goal?.start ?? localDate())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event: FormEvent) {
    event.preventDefault()
    const t = parseCents(target), i = parseCents(initial)
    if (t === null || t <= 0 || i === null) {
      setError('目标须大于零，金额最多两位小数，且须在安全数值范围内。')
      return
    }
    setBusy(true)
    try {
      await updateWealth({ target:t, initial:i, start, enabled:true, ...(goal ? {} : { hidden:false }) })
      close()
    } catch { setError('保存失败，请检查日期和金额后重试。'); setBusy(false) }
  }
  const palette = brandColors[data.appearance?.brand ?? 'black']
  const selected = parseCents(target)
  return <Dialog title="财富目标" onClose={() => { if (!busy) close() }}>
    <form className="wealth-form" onSubmit={save} onChange={() => setError('')}
      style={{'--goal-color':palette.base,'--goal-ink':palette.ink} as CSSProperties}>
      <div className="goal-body">
        <p>选择一个财富积累目标</p>
        <div className="wealth-presets">{stages.map((n,index) => (
          <button type="button" key={n} aria-label={stageName(n)+'元'} aria-describedby={'stage-'+n}
            aria-pressed={selected === n} onClick={() => { setTarget(inputAmount(n)); setError('') }}>
            <strong>{stageName(n)}元</strong>
            <span id={'stage-'+n}>{stageDescriptions[index]}</span>
          </button>
        ))}</div>
        <label className="goal-target">目标金额（元）
          <input className="field" inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} required />
        </label>
        <fieldset>
          <legend>积累起点</legend>
          <label>初始积累<input aria-label="初始积累（元）" value={initial} onChange={e => setInitial(e.target.value)} required />元</label>
          <label>起算日期<input type="date" value={start} onChange={e => setStart(e.target.value)} required /></label>
        </fieldset>
        {earliest && <button className="goal-earliest" type="button" onClick={() => setStart(earliest)}>从最早记账日期开始</button>}
        <p>初始积累 + 起算日后的累计净额</p>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="wealth-buttons">
      {goal?.enabled && <button className="goal-disable" type="button" disabled={busy} onClick={async () => {
        setBusy(true)
        try { await updateWealth({enabled:false}); close() } catch { setError('关闭失败，请重试。'); setBusy(false) }
      }}>关闭财富目标</button>}
        <button className="btn" type="button" disabled={busy} onClick={close}>取消</button>
        <button className="btn btn-primary" disabled={busy}>保存</button>
      </div>
    </form>
  </Dialog>
}

function Progress({ data, goal }: {data: LedgerData; goal: WealthGoal}) {
  const balance = wealthBalance(data.entries, goal), target = BigInt(goal.target)
  const absolute = balance < 0n ? -balance : balance
  const percent = (balance < 0n ? '−' : '') + formatAmount((absolute * 10000n + target / 2n) / target) + '%'
  const fill = Math.min(100, Math.max(0, Number(balance) / goal.target * 100))
  const nodes = [...new Set([...stages, goal.target])].sort((a,b) => a-b)
  const active = nodes.indexOf(goal.target)
  return <>
    <div className="wealth-total"><small>当前积累</small><strong>{money(balance)}</strong></div>
    <div className="wealth-main">
      <div className="wealth-gauge">
        <svg viewBox="0 0 240 126" aria-hidden="true"><path d="M10 116a110 110 0 0 1 220 0" /><path className="wealth-fill" d="M10 116a110 110 0 0 1 220 0" pathLength="100" strokeDasharray="100" strokeDashoffset={100-fill} opacity={fill ? 1 : 0} /></svg>
        <div className="wealth-reading"><strong>{percent}</strong><small>{balance >= target ? '目标已达成' : '目标完成度'}</small></div>
      </div>
      <div className="wealth-ends"><span>0</span><span>{stages.includes(goal.target) ? stageName(goal.target) : money(target)}</span></div>
    </div>
    <div className="wealth-detail"><div><small>当前目标</small><b>{money(target)}</b></div>
      <div><small>{balance > target ? '超出目标' : '距离目标还差'}</small><b>{money(balance > target ? balance-target : target-balance)}</b></div></div>
    <ol className="wealth-stages">{nodes.map((n,index) => <li key={n} data-distance={Math.abs(index-active)} data-reached={balance>=BigInt(n)} aria-current={index===active ? 'step' : undefined}>{stageName(n)}</li>)}</ol>
  </>
}

export default function Wealth({data,children}: {data: LedgerData; children: React.ReactNode}) {
  const goal = data.preferences.wealth
  const color = data.appearance?.brand ?? 'black'
  const [edit,setEdit] = useState(false)
  const [error,setError] = useState('')
  return <section className="wealth" aria-label="财富总览" style={{'--wealth-accent': color === 'black' || color === 'white' ? 'var(--ink)' : brandColors[color].base} as CSSProperties}>
    <header><h2>财富总览</h2><div>{goal?.enabled && <button aria-label={goal.hidden ? '显示财富金额' : '隐藏财富金额'} onClick={() => void updateWealth({hidden:!goal.hidden}).catch(() => setError('更新失败，请重试。'))}>{goal.hidden ? <EyeOff/> : <Eye/>}</button>}
      <button onClick={() => setEdit(true)}><SlidersHorizontal/>{goal?.enabled ? '调整目标' : goal ? '重新开启' : '设置目标'}</button></div></header>
    {goal?.enabled ? goal.hidden ? <p>财富金额已隐藏</p> : <Progress data={data} goal={goal}/> : <p>{goal ? '财富目标已关闭，重新开启可继续查看。' : '设定一个长期积累目标，记录每一次财富增长。'}</p>}
    {error && <p role="alert">{error}</p>}
    {children}
    {edit && <GoalForm data={data} close={() => setEdit(false)}/>}
  </section>
}
