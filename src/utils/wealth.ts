import type { Entry, WealthGoal } from '../types/index.ts'
import { localDate, validTimestamp } from './ledger.ts'

export const stages = [1, 10, 30, 50, 100, 300, 500, 1000].map(n => n * 1000000)

export function parseCents(text: string) {
  if (!/^-?(?:\d{1,14}(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) return null
  const [whole, fraction = ''] = text.replace('-', '').split('.')
  const amount = Number(BigInt(whole || '0') * 100n + BigInt(fraction.padEnd(2, '0')))
  return Number.isSafeInteger(amount) ? (text.startsWith('-') ? -amount : amount) : null
}

export function validGoal(value: unknown): value is WealthGoal {
  if (!value || typeof value !== 'object') return false
  const g = value as Partial<WealthGoal>
  return typeof g.enabled === 'boolean' && typeof g.hidden === 'boolean'
    && Number.isSafeInteger(g.target) && Number(g.target) > 0 && Number.isSafeInteger(g.initial)
    && typeof g.start === 'string' && validTimestamp(g.start + 'T00:00:00.000Z')
}

export function wealthBalance(entries: Entry[], goal: WealthGoal) {
  return entries.reduce((sum, entry) => localDate(entry.occurredAt) >= goal.start ? sum + BigInt(entry.amountCents) : sum, BigInt(goal.initial))
}
