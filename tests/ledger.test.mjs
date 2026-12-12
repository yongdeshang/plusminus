import assert from 'node:assert/strict'
import test from 'node:test'
import { makeBackup, parseBackup, toCsv } from '../src/utils/backup.ts'
import { filterEntries, formatAmount, parseAmount, totals } from '../src/utils/ledger.ts'
import { planMerge } from '../src/utils/merge.ts'
import { analyze } from '../src/utils/analysis.ts'

test('日、周、月、季和跨年统计都保留空周期，桶内收支之和精确等于总额', () => {
  for (const [end, count] of [['2025-01-31',31],['2025-03-01',9],['2025-07-01',7],['2028-01-01',13],['2035-01-01',11]]) {
    const first = new Date('2025-01-01T00:00:00').toISOString()
    const last = new Date(end+'T23:59:59').toISOString()
    const amounts=[99999999999,-1,-99999999999]
    const entries=amounts.map((amountCents,i)=>({amountCents,occurredAt:i===0?first:last}))
    const stats=analyze(entries,'custom',{start:'2025-01-01',end},end)
    assert.equal(stats.buckets.length,count)
    assert.equal(stats.buckets[0].income,99999999999n)
    assert.equal(stats.buckets.at(-1).expense,100000000000n)
    assert.equal(stats.buckets.reduce((sum,b)=>sum+b.income-b.expense,0n),stats.net)
    assert.equal(stats.net,-1n)
  }
})

const timestamp = new Date(2026, 0, 15, 12).toISOString()
function entry(id, amountCents, occurredAt = timestamp, projectId = 'subscription') {
  return { id, amountCents, occurredAt, projectId, note: '', createdAt: timestamp, updatedAt: timestamp }
}
const project = { id: 'subscription', name: 'AI 订阅', archived: false, sortOrder: 0, createdAt: timestamp }
const entries = [14000, -10800, 13500, -10800].map((cents, i) => entry(String(i), cents))
const data = { projects: [project], entries, preferences: { theme: 'system', selectedProjectId: project.id } }

test('金额由十进制字符串转换为整数分，拒绝零、负数及无效输入', () => {
  const valid = [['.01', 1], ['0.29', 29], ['1.', 100], ['140', 14000], ['140.5', 14050], ['999999999.99', 99999999999]]
  for (const [input, cents] of valid) assert.equal(parseAmount(input), cents, input)
  for (const input of ['', '0', '0.00', '.', '-12', '+4', '0.001', '1..2', '2e5', '1000000000', ' 4', 'NaN']) {
    assert.equal(parseAmount(input), null, input)
  }
  assert.equal(formatAmount(-123456), '−1,234.56')
})

test('同一项目的四笔流水净额为 59 元，余额和收支按流水实时计算', () => {
  assert.deepEqual(totals(entries), { income: 27500n, expense: 21600n, net: 5900n })
  const otherProject = entry('independent', -5999, timestamp, 'other')
  const all = [...entries, otherProject]
  assert.equal(totals(all.filter(item => item.projectId === 'other')).net, -5999n)
  assert.equal(totals(all).net, -99n)
  const modified = entries.map(item => item.id === '0' ? { ...item, amountCents: -100 } : item)
  assert.equal(totals(modified).net, -8200n)
  assert.equal(totals(modified.filter(item => item.id !== '1')).net, 2600n)
  const large = Array(100001).fill({ amountCents: 99_999_999_999 })
  assert.equal(totals(large).net, 100001n * 99_999_999_999n)
})

test('按本地日历筛选、跨年上月及自定义日期的末日完整计入', () => {
  const now = new Date(2026, 0, 15, 12)
  const items = [
    entry('dec', 100, new Date(2025, 11, 31, 23, 59, 59).toISOString()),
    entry('jan-start', 100, new Date(2026, 0, 1, 0, 0).toISOString()),
    entry('jan-end', 100, new Date(2026, 0, 31, 23, 59, 59, 999).toISOString()),
    entry('feb', 100, new Date(2026, 1, 1, 0, 0).toISOString()),
  ]
  function ids(range, start, end) { return filterEntries(items, range, start, end, now).map(item => item.id) }
  assert.deepEqual(ids('month'), ['jan-end', 'jan-start'])
  assert.deepEqual(ids('lastMonth'), ['dec'])
  assert.deepEqual(ids('year'), ['feb', 'jan-end', 'jan-start'])
  assert.deepEqual(ids('all'), ['feb', 'jan-end', 'jan-start', 'dec'])
  assert.deepEqual(ids('custom', '2026-01-31', '2026-01-31'), ['jan-end'])
  assert.deepEqual(ids('custom', '2026-02-01', '2026-01-31'), [])
})

test('完整备份可无损往返，损坏、重复、无效日期及失去项目的流水被拒绝', () => {
  const backup = makeBackup(data)
  assert.deepEqual(parseBackup('\uFEFF' + JSON.stringify(backup)), backup)
  for (const modify of [
    candidate => { candidate.version = 2 },
    candidate => { candidate.appVersion = null },
    candidate => { candidate.preferences.backupReminders = 'yes' },
    candidate => { candidate.appearance = { brand: 'black', projects: { unknown: { icon: 'folder', color: '#666862' } } } },
    candidate => { candidate.entries[0].amountCents = 1.3 },
    candidate => { candidate.entries[0].amountCents = 0 },
    candidate => { candidate.entries[0].projectId = 'unknown' },
    candidate => { candidate.entries[0].occurredAt = '2026-02-30T00:00:00.000Z' },
    candidate => { candidate.entries.push(candidate.entries[0]) },
    candidate => { candidate.projects.push(candidate.projects[0]) },
    candidate => { candidate.projects[0].archived = true },
  ]) {
    const candidate = structuredClone(backup)
    modify(candidate)
    assert.throws(() => parseBackup(JSON.stringify(candidate)))
  }
  assert.throws(() => parseBackup('['))
})

test('合并保留本机排序，追加新项目和外观，再次导入跳过已有记录', () => {
  const existing = { ...project, sortOrder: 7 }
  const local = { ...data, projects: [existing] }
  const incomingProject = { ...project, id: 'other', name: '另一本账', sortOrder: 1 }
  const style = { icon: 'folder', color: '#666862' }
  const incomingEntry = entry('new', -1, timestamp, 'other')
  const incoming = makeBackup({
    ...data, projects: [project, incomingProject], entries: [...entries, incomingEntry],
    appearance: { brand: 'black', projects: { other: style } },
  })
  const first = planMerge(local, incoming)
  assert.deepEqual(first.conflicts, [])
  assert.equal(first.orderDifferences, 1)
  assert.deepEqual(first.projects, [{ ...incomingProject, sortOrder: 8 }])
  assert.deepEqual(first.entries, [incomingEntry])
  assert.deepEqual(first.styles, { other: style })
  const next = { ...local, projects: [...local.projects, ...first.projects], entries: [...entries, ...first.entries], appearance: { brand: 'black', projects: first.styles } }
  const repeated = planMerge(next, incoming)
  assert.deepEqual([repeated.projects, repeated.entries, repeated.conflicts], [[], [], []])
  const changed = structuredClone(incoming)
  changed.projects[0].archived = true
  changed.appearance.projects.other.color = '#FFFFFF'
  changed.entries[0].amountCents += 1
  assert.equal(planMerge(next, changed).conflicts.length, 3)
})

test('CSV 保留负金额、嵌入的引号及换行，公式样式的备注按文本导出', () => {
  const input = { ...data, entries: [{ ...entries[1], note: '=SUM("1,2")\n下一行' }] }
  const csv = toCsv(input)
  assert.equal(csv.charCodeAt(0), 0xfeff)
  assert.ok(csv.includes('"AI 订阅",支出,-108.00,"\'=SUM(""1,2"")\n下一行"'))
})
