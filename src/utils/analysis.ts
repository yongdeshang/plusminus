import type { DateRange, Entry } from '../types/index.ts'
import { localDate } from './ledger.ts'

// Convert local calendar labels to day numbers only after resolving the entry's local date.
const dayMs = 86400000
const ordinal = (label: string) => Date.parse(label + 'T00:00:00Z') / dayMs
const label = (day: number) => new Date(day * dayMs).toISOString().slice(0,10)
export interface Bucket { start: string; end: string; tick: string; income: bigint; expense: bigint }

export function analysisDates(entries: Entry[], period: DateRange, custom: {start:string;end:string}, today: string) {
  const dated = entries.map(entry => ({ day:localDate(entry.occurredAt) }))
  const first = dated.reduce((a,e)=>e.day<a?e.day:a,dated[0]?.day ?? today)
  const last = dated.reduce((a,e)=>e.day>a?e.day:a,dated[0]?.day ?? today)
  let start = first, end = last
  if (period === 'custom') ({start,end} = custom)
  if (period === 'month' || period === 'year') {
    start = period === 'year' ? today.slice(0,4)+'-01-01' : today.slice(0,7)+'-01'
    end = last > today ? last : today
  }
  if (period === 'lastMonth') {
    end = label(ordinal(today.slice(0,7)+'-01') - 1)
    start = end.slice(0,7)+'-01'
  }
  return { start, end }
}

export function analyze(entries: Entry[], period: DateRange, custom: {start:string;end:string}, today: string) {
  const {start,end} = analysisDates(entries,period,custom,today)
  const dated = entries.map(entry => ({day:localDate(entry.occurredAt), amount:BigInt(entry.amountCents)}))
  const days = ordinal(end)-ordinal(start)+1
  const months = period==='year' ? 1 : days<=90 ? 0 : days<=731 ? 1 : days<=2192 ? 3 : 12*Math.max(1,Math.ceil(days/(365.25*32)))
  const step = days<=31 ? 1 : 7
  const buckets: Bucket[] = []
  for (let day=ordinal(start); day<=ordinal(end);) {
    const date = new Date(day*dayMs)
    let next = day+step
    if (months) {
      date.setUTCDate(1)
      date.setUTCMonth(Math.floor(date.getUTCMonth()/months)*months+months)
      next = date.getTime()/dayMs
    }
    const from=label(day), to=label(Math.min(next-1,ordinal(end)))
    const tick=months>=12 ? from.slice(0,4) : months===3 ? from.slice(2,4)+'Q'+Math.ceil(Number(from.slice(5,7))/3) : months===1 ? (days>366?from.slice(2,4)+'/':'')+Number(from.slice(5,7))+'月' : from.slice(5).replace('-','/')
    buckets.push({start:from,end:to,tick,income:0n,expense:0n})
    day=next
  }
  let income=0n, expense=0n
  for (const {day,amount} of dated) {
    let lo=0, hi=buckets.length
    while(lo+1<hi){const mid=Math.floor((lo+hi)/2); if(buckets[mid].start<=day)lo=mid;else hi=mid}
    const bucket=buckets[lo]
    if(amount>0n){bucket.income+=amount;income+=amount}else{bucket.expense-=amount;expense-=amount}
  }
  return {start,end,buckets,income,expense,net:income-expense}
}
