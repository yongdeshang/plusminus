import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { Delete, Keyboard, Minus, PencilLine, Plus } from 'lucide-react'
import { addEntry } from '../database'
import type { Entry } from '../types'
import { parseAmount } from '../utils/ledger'

const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'Backspace']

function applyKey(current: string, key: string) {
  if (key === 'Backspace') return current.slice(0, -1)
  if (key === '.') return current.includes('.') ? current : (current || '0') + '.'
  if (!/^\d$/.test(key)) return current
  const [integer, fraction] = current.split('.')
  if ((fraction === undefined && integer.length >= 9) || fraction?.length === 2) return current
  return current === '0' ? key : current + key
}

export default function Calculator({ selected, chosenDate, onSaved, onError }: {
  chosenDate: string
  selected: string | null
  onSaved: (entry: Entry) => void
  onError: (message: string) => void
}) {
  const [input, setInput] = useState('')
  const latestInput = useRef('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const cents = parseAmount(input)
  const disabled = !selected || !cents || busy
  function changeInput(next: string) {
    latestInput.current = next
    setInput(next)
  }
  function pressKey(key: string) {
    if (!saving.current) changeInput(applyKey(latestInput.current, key))
  }
  async function save(sign: 1 | -1) {
    const amount = parseAmount(latestInput.current)
    if (!selected || !amount || saving.current) return
    saving.current = true
    setBusy(true)
    try {
      const occurred = new Date()
      if (chosenDate) {
        const [year, month, day] = chosenDate.split('-').map(Number)
        occurred.setFullYear(year, month - 1, day)
      }
      const entry = await addEntry({projectId: selected, amountCents: sign * amount, note: note.trim(),
        occurredAt: chosenDate ? occurred.toISOString() : undefined})
      changeInput('')
      setNote('')
      onSaved(entry)
    } catch (error) {
      onError(error instanceof Error ? error.message : '未能保存，请重试。')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    const el = event.target
    if (saving.current || event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented ||
        document.querySelector('dialog[open],.update-banner.updating') || (el instanceof HTMLElement && (el.isContentEditable || el.closest('input,textarea,select')))) return
    if (keys.includes(event.key)) {
      event.preventDefault()
      pressKey(event.key)
    } else if (event.key === '+' || event.key === '-') {
      event.preventDefault()
      if (!event.repeat) void save(event.key === '+' ? 1 : -1)
    }
  })
  useLayoutEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  const display = input || '0.00'
  return (
    <section className="calculator" aria-label="记账键盘" data-update-busy={Boolean(input || note || busy)}>
      <div className="calc-screen">
        <div className="calc-label"><h2>输入金额</h2><span className="currency-tag">CNY</span></div>
        <div className={'amount-display' + (display.length > 8 ? ' amount-compact' : '')}>
          <span>¥</span><output aria-label="输入金额">{display}</output>
          <input className="mobile-amount" aria-label="输入记账金额" type="text" inputMode="decimal"
            autoComplete="off" enterKeyHint="done" placeholder="0.00" value={input} disabled={busy}
            onChange={event => {
              const next = event.target.value
              if (/^\d{0,9}(?:\.\d{0,2})?$/.test(next)) changeInput(next.startsWith('.') ? '0' + next : next)
            }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
        </div>
        <label className="note-field"><PencilLine size={15} /><input aria-label="备注" value={note} maxLength={500}
          placeholder="添加备注（选填）" onChange={event => setNote(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} /></label>
      </div>
      <div className="calc-keys">
        <div className="key-grid">
          {keys.map(key => <button type="button" key={key} disabled={busy} aria-label={key === 'Backspace' ? '删除一位' : key}
            onClick={() => pressKey(key)}>{key === 'Backspace' ? <Delete size={23} strokeWidth={1.65} /> : key}</button>)}
        </div>
        <div className="operation-grid">
          <button disabled={disabled} className="expense" onClick={() => void save(-1)}><Minus size={23} />支出</button>
          <button disabled={disabled} className="income" onClick={() => void save(1)}><Plus size={23} />收入</button>
        </div>
      </div>
    </section>
  )
}

export function KeyboardHint() {
  return <div className="keyboard-hint"><Keyboard size={15} /><span>支持键盘输入</span><i /><kbd>−</kbd><span>支出</span><kbd>+</kbd><span>收入</span></div>
}
