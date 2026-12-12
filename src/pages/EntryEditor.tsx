import { useState, type FormEvent } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import Dialog from '../components/Dialog'
import { deleteEntry, updateEntry } from '../database'
import type { Entry, Project } from '../types'
import { formatAmount, localDate, parseAmount } from '../utils/ledger'

interface EntryEditorProps {
  entry: Entry
  projects: Project[]
  onClose: () => void
  onComplete: (message: string) => void
}

function localMinute(iso: string) {
  const date = new Date(iso)
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${localDate(date)}T${hour}:${minute}`
}

export default function EntryEditor({ entry, projects, onClose, onComplete }: EntryEditorProps) {
  const [amount, setAmount] = useState(() => formatAmount(Math.abs(entry.amountCents)).replaceAll(',', ''))
  const [direction, setDirection] = useState(entry.amountCents > 0 ? 1 : -1)
  const [projectId, setProjectId] = useState(entry.projectId)
  const [note, setNote] = useState(entry.note)
  const [dateTime, setDateTime] = useState(() => localMinute(entry.occurredAt))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const cents = parseAmount(amount)
  const projectChoices = projects.filter(project => !project.archived || project.id === entry.projectId)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cents || !dateTime || pending) return
    const changedDate = new Date(dateTime)
    if (!Number.isFinite(changedDate.getTime()) || localMinute(changedDate.toISOString()) !== dateTime) {
      setError('请选择有效的日期和时间。')
      return
    }
    setPending(true)
    setError('')
    try {
      await updateEntry(entry.id, {
        projectId,
        note: note.trim(),
        amountCents: direction * cents,
        occurredAt: dateTime === localMinute(entry.occurredAt) ? entry.occurredAt : changedDate.toISOString(),
      }, entry.updatedAt)
      onComplete('流水已更新')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试。')
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await deleteEntry(entry.id, entry.updatedAt)
      onComplete('流水已删除')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败，请重试。')
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog title={confirmDelete ? '删除这笔流水？' : '编辑流水'} onClose={() => { if (!pending) onClose() }}>
      {confirmDelete ? (
        <div className="ledger-form">
          <p className="ledger-confirm-copy">
            {projects.find(project => project.id === entry.projectId)?.name} 的这笔
            {entry.amountCents > 0 ? '收入' : '支出'} ¥{formatAmount(Math.abs(entry.amountCents))}
            将被永久删除。
          </p>
          {error && <p className="ledger-error" role="alert">{error}</p>}
          <div className="ledger-form-actions">
            <button type="button" className="btn" disabled={pending} onClick={() => { setConfirmDelete(false); setError('') }}>取消</button>
            <button type="button" className="btn btn-primary" disabled={pending} onClick={remove}>确认删除</button>
          </div>
        </div>
      ) : (
        <form className="ledger-form" onSubmit={save}>
          <div className="ledger-direction" role="group" aria-label="收支方向">
            <button type="button" aria-pressed={direction < 0} onClick={() => setDirection(-1)}><Minus size={16} />支出</button>
            <button type="button" aria-pressed={direction > 0} onClick={() => setDirection(1)}><Plus size={16} />收入</button>
          </div>
          <label>金额（元）
            <input className="field ledger-amount-input" type="text" inputMode="decimal" required
              value={amount} onChange={event => setAmount(event.target.value)} autoComplete="off"
              aria-invalid={Boolean(amount && !cents)} />
          </label>
          {amount && !cents && <p className="ledger-field-help">请输入大于零的金额，最多九位整数和两位小数。</p>}
          <label>所属项目
            <select className="field" value={projectId} onChange={event => setProjectId(event.target.value)}>
              {projectChoices.map(project => (
                <option key={project.id} value={project.id}>{project.name}{project.archived ? '（已归档）' : ''}</option>
              ))}
            </select>
          </label>
          <label>日期与时间
            <input className="field" type="datetime-local" required value={dateTime}
              onChange={event => setDateTime(event.target.value)} />
          </label>
          <label>备注
            <input className="field" type="text" value={note} placeholder="添加备注（选填）"
              onChange={event => setNote(event.target.value)} />
          </label>
          {error && <p className="ledger-error" role="alert">{error}</p>}
          <div className="ledger-form-actions">
            <button type="button" className="ledger-delete" disabled={pending}
              onClick={() => { setConfirmDelete(true); setError('') }}><Trash2 size={15} />删除流水</button>
            <button type="submit" className="btn btn-primary" disabled={!cents || !dateTime || pending}>保存修改</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
