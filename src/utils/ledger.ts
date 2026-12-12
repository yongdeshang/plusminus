import type { DateRange, Entry } from '../types/index.ts'

export const MAX_AMOUNT_CENTS = 99_999_999_999
export const MAX_PROJECT_NAME_LENGTH = 24
const integerFormatter = new Intl.NumberFormat('zh-CN')

export function parseAmount(input: string): number | null {
  if (!/^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)) return null
  const [whole, fraction = ''] = input.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return cents > 0 && cents <= MAX_AMOUNT_CENTS ? cents : null
}

export function formatAmount(cents: number | bigint): string {
  const absolute = BigInt(cents < 0 ? -cents : cents)
  const whole = integerFormatter.format(absolute / 100n)
  const fraction = String(absolute % 100n).padStart(2, '0')
  return `${cents < 0 ? '−' : ''}${whole}.${fraction}`
}

export function totals(entries: readonly Entry[]) {
  let income = 0n
  let expense = 0n
  for (const entry of entries) {
    if (entry.amountCents > 0) income += BigInt(entry.amountCents)
    else expense -= BigInt(entry.amountCents)
  }
  return { income, expense, net: income - expense }
}

export function localDate(value: Date | string = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function newestFirst(a: Entry, b: Entry): number {
  return b.occurredAt.localeCompare(a.occurredAt)
    || b.createdAt.localeCompare(a.createdAt)
    || b.id.localeCompare(a.id)
}

export function filterEntries(
  entries: readonly Entry[],
  range: DateRange,
  start?: string,
  end?: string,
  now = new Date(),
): Entry[] {
  const year = now.getFullYear()
  const month = now.getMonth()
  let first = start
  let last = end
  if (range === 'all') return [...entries].sort(newestFirst)
  if (range === 'month' || range === 'lastMonth') {
    const selectedMonth = range === 'month' ? month : month - 1
    first = localDate(new Date(year, selectedMonth, 1))
    last = localDate(new Date(year, selectedMonth + 1, 0))
  } else if (range === 'year') {
    first = localDate(new Date(year, 0, 1))
    last = localDate(new Date(year, 11, 31))
  }
  if (!first || !last || first > last) return []
  const from = first
  const to = last
  return entries.filter(({ occurredAt }) => {
    const day = localDate(occurredAt)
    return day >= from && day <= to
  }).sort(newestFirst)
}

export function validTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}

export function validAmount(cents: unknown): cents is number {
  return typeof cents === 'number' && Number.isSafeInteger(cents)
    && cents !== 0 && Math.abs(cents) <= MAX_AMOUNT_CENTS
}

export function validName(name: unknown): name is string {
  return typeof name === 'string' && name.trim().length > 0
    && [...name].length <= MAX_PROJECT_NAME_LENGTH
}
