import type { ReactNode } from 'react'
import type { Entry } from '../types'
import { formatAmount } from '../utils/ledger'

export default function EntryRow({ entry, name, icon, children, onEdit }: {
  entry: Entry
  name: string
  icon: ReactNode
  children: ReactNode
  onEdit: (entry: Entry) => void
}) {
  const income = entry.amountCents > 0
  return (
    <button type="button" onClick={() => onEdit(entry)}>
      <span className="entry-arrow">{icon}</span>
      <span className="recent-name"><strong>{name}</strong><small>{children}</small></span>
      <span className="recent-money" data-direction={income ? 'income' : 'expense'}>
        {income ? '+' : '−'}{formatAmount(Math.abs(entry.amountCents))}
      </span>
    </button>
  )
}
