import type { Appearance, Backup, Entry, EntryInput, LedgerData, Preferences, Project, Theme } from '../types/index.ts'
import { brandColors, defaultBrand, type BrandColor } from '../brand/icons.ts'
import { validProjectStyle, type ProjectStyle } from '../utils/projectStyles.ts'
import { downloadBackup, makeBackup, validateBackup } from '../utils/backup.ts'
import { newestFirst, validAmount, validName, validTimestamp } from '../utils/ledger.ts'
import { result, transact } from './connection.ts'
import { planMerge } from '../utils/merge.ts'

export { subscribeLedger } from './connection.ts'

const DEFAULT_PREFERENCES: Preferences = { selectedProjectId: null, theme: 'system' }

function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Local-network HTTP previews can use getRandomValues outside a secure context.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

function sortProjects(projects: Project[]): Project[] {
  return projects.sort((a, b) => a.sortOrder - b.sortOrder)
}

async function preferencesOf(transaction: IDBTransaction): Promise<Preferences> {
  const prefs = await result(transaction.objectStore('settings').get('preferences'))
  return prefs ?? { ...DEFAULT_PREFERENCES }
}

function putPreferences(transaction: IDBTransaction, preferences: Preferences) {
  return result(transaction.objectStore('settings').put(preferences, 'preferences'))
}

async function readData(transaction: IDBTransaction): Promise<LedgerData> {
  const settings = transaction.objectStore('settings')
  const [projects, entries, preferences, appearance, lastBackupAt, reminderDeferredAt] = await Promise.all([
    result<Project[]>(transaction.objectStore('projects').getAll()),
    result<Entry[]>(transaction.objectStore('entries').getAll()),
    preferencesOf(transaction),
    result<Appearance | undefined>(transaction.objectStore('settings').get('appearance')),
    result<string | undefined>(settings.get('lastBackupAt')),
    result<string | undefined>(settings.get('reminderDeferredAt')),
  ])
  return { projects: sortProjects(projects), entries: entries.sort(newestFirst), preferences, ...(appearance && { appearance }), lastBackupAt, reminderDeferredAt }
}

export function readLedger(): Promise<LedgerData> {
  return transact(['projects', 'entries', 'settings'], 'readonly', readData)
}

async function findProject(transaction: IDBTransaction, id: string): Promise<Project> {
  const project: Project | undefined = await result(transaction.objectStore('projects').get(id))
  if (!project) throw new Error('项目已不存在，请重新选择')
  return project
}

function projectName(name: string): string {
  const trimmed = name.trim()
  if (!validName(trimmed)) throw new Error('项目名称请输入 1 至 24 个字')
  return trimmed
}

async function updateAppearance(tx: IDBTransaction, update: (current: Appearance) => Appearance) {
  const store = tx.objectStore('settings')
  const previous = await result<Appearance | undefined>(store.get('appearance'))
  await result(store.put(update(previous ?? { brand: defaultBrand, projects: {} }), 'appearance'))
}

function saveProjectStyle(tx: IDBTransaction, id: string, style: ProjectStyle) {
  if (!validProjectStyle(style)) throw new Error('请选择有效的项目图标和颜色')
  return updateAppearance(tx, current => ({ ...current, projects: { ...current.projects, [id]: style } }))
}

export function setBrandColor(color: BrandColor) {
  if (!Object.hasOwn(brandColors, color)) throw new Error('请选择有效的图标配色')
  return transact(['settings'], 'readwrite', tx => updateAppearance(tx, current => ({ ...current, brand: color })))
}

export function createProject(name: string, style?: ProjectStyle): Promise<Project> {
  return transact(['projects', 'settings'], 'readwrite', async tx => {
    const normalized = projectName(name)
    const store = tx.objectStore('projects')
    const projects = sortProjects(await result<Project[]>(store.getAll()))
    const last = projects.at(-1)
    let sortOrder = (last?.sortOrder ?? -1) + 1
    if (!Number.isSafeInteger(sortOrder)) {
      sortOrder = 0
      for (const p of projects) { if (p.sortOrder !== sortOrder) break; sortOrder++ }
    }
    const project: Project = {
      id: newId(), name: normalized, createdAt: new Date().toISOString(),
      sortOrder, archived: false,
    }
    await result(store.add(project))
    if (style) await saveProjectStyle(tx, project.id, style)
    const prefs = await preferencesOf(tx)
    await putPreferences(tx, { ...prefs, selectedProjectId: project.id })
    return project
  })
}

export function renameProject(id: string, name: string, style?: ProjectStyle): Promise<void> {
  return transact(['projects', 'settings'], 'readwrite', async tx => {
    const project = await findProject(tx, id)
    await result(tx.objectStore('projects').put({ ...project, name: projectName(name) }))
    if (style) await saveProjectStyle(tx, id, style)
  })
}

export function moveProject(id: string, delta: -1 | 1): Promise<void> {
  return transact(['projects'], 'readwrite', async tx => {
    if (delta !== -1 && delta !== 1) throw new Error('排序方向无效')
    const project = await findProject(tx, id)
    const store = tx.objectStore('projects')
    const projects = sortProjects(await result<Project[]>(store.getAll()))
      .filter(item => item.archived === project.archived)
    const position = projects.findIndex(item => item.id === id)
    const neighbor = projects[position + delta]
    if (!neighbor) return
    await Promise.all([
      result(store.put({ ...project, sortOrder: neighbor.sortOrder })),
      result(store.put({ ...neighbor, sortOrder: project.sortOrder })),
    ])
  })
}

export function archiveProject(id: string, archived: boolean): Promise<void> {
  return transact(['projects', 'settings'], 'readwrite', async tx => {
    const project = await findProject(tx, id)
    const store = tx.objectStore('projects')
    await result(store.put({ ...project, archived }))
    const prefs = await preferencesOf(tx)
    if (!archived && prefs.selectedProjectId === null) {
      await putPreferences(tx, { ...prefs, selectedProjectId: id })
    } else if (archived && prefs.selectedProjectId === id) {
      const projects = sortProjects(await result<Project[]>(store.getAll()))
      const next = projects.find(item => !item.archived)
      await putPreferences(tx, { ...prefs, selectedProjectId: next?.id ?? null })
    }
  })
}

export function selectProject(id: string): Promise<void> {
  return transact(['projects', 'settings'], 'readwrite', async tx => {
    const project = await findProject(tx, id)
    if (project.archived) throw new Error('项目已归档，请选择使用中的项目')
    const prefs = await preferencesOf(tx)
    await putPreferences(tx, { ...prefs, selectedProjectId: id })
  })
}

export function setTheme(theme: Theme): Promise<void> {
  return transact(['settings'], 'readwrite', async tx => {
    if (!['light', 'dark', 'system'].includes(theme)) throw new Error('外观选项无效')
    const prefs = await preferencesOf(tx)
    await putPreferences(tx, { ...prefs, theme })
  })
}

function checkInput(input: EntryInput): void {
  if (!validAmount(input.amountCents)) throw new Error('请输入有效的非零金额，最多两位小数')
  if (typeof input.note !== 'string') throw new Error('备注格式无效')
  if (input.occurredAt !== undefined && !validTimestamp(input.occurredAt)) throw new Error('交易日期无效')
}

export function addEntry(input: EntryInput): Promise<Entry> {
  return transact(['projects', 'entries'], 'readwrite', async tx => {
    checkInput(input)
    const project = await findProject(tx, input.projectId)
    if (project.archived) throw new Error('项目已归档，请选择使用中的项目')
    const now = new Date().toISOString()
    const entry: Entry = {
      id: newId(), projectId: input.projectId, amountCents: input.amountCents,
      note: input.note, occurredAt: input.occurredAt ?? now, createdAt: now, updatedAt: now,
    }
    await result(tx.objectStore('entries').add(entry))
    return entry
  })
}

async function findEntry(tx: IDBTransaction, id: string, expectedUpdatedAt?: string): Promise<Entry> {
  const entry: Entry | undefined = await result(tx.objectStore('entries').get(id))
  if (!entry) throw new Error('这笔流水已不存在')
  if (expectedUpdatedAt && entry.updatedAt !== expectedUpdatedAt) throw new Error('流水已在其他窗口修改，请重新打开')
  return entry
}

export function updateEntry(id: string, input: EntryInput, expectedUpdatedAt?: string): Promise<Entry> {
  return transact(['projects', 'entries'], 'readwrite', async tx => {
    checkInput(input)
    const entry = await findEntry(tx, id, expectedUpdatedAt)
    const project = await findProject(tx, input.projectId)
    if (project.archived && project.id !== entry.projectId) throw new Error('无法将流水移入已归档项目')
    const updatedAt = new Date(Math.max(Date.now(), Date.parse(entry.updatedAt) + 1)).toISOString()
    const updated: Entry = {
      ...entry, projectId: project.id, amountCents: input.amountCents,
      note: input.note, occurredAt: input.occurredAt ?? entry.occurredAt, updatedAt,
    }
    await result(tx.objectStore('entries').put(updated))
    return updated
  })
}

export function deleteEntry(id: string, expectedUpdatedAt?: string): Promise<void> {
  return transact(['entries'], 'readwrite', async tx => {
    await findEntry(tx, id, expectedUpdatedAt)
    await result(tx.objectStore('entries').delete(id))
  })
}

function sameLedger(a: LedgerData, b: LedgerData) {
  return JSON.stringify([a.projects, a.entries, a.preferences, a.appearance]) === JSON.stringify([b.projects, b.entries, b.preferences, b.appearance])
}

export async function restoreBackup(candidate: Backup, reviewed: LedgerData): Promise<void> {
  const backup = validateBackup(candidate)
  await transact(['projects', 'entries', 'settings', 'recovery'], 'readwrite', async tx => {
    const before = await readData(tx)
    if (!sameLedger(before, reviewed)) throw new Error('当前账本已发生变化，请重新核对数量并确认恢复。')
    await result(tx.objectStore('recovery').put(makeBackup(before), 'before-restore'))
    const projects = tx.objectStore('projects')
    const entries = tx.objectStore('entries')
    await Promise.all([result(projects.clear()), result(entries.clear())])
    await Promise.all([
      ...backup.projects.map(project => result(projects.add(project))),
      ...backup.entries.map(entry => result(entries.add(entry))),
      putPreferences(tx, backup.preferences),
      backup.appearance ? result(tx.objectStore('settings').put(backup.appearance, 'appearance'))
        : result(tx.objectStore('settings').delete('appearance')),
    ])
  })
}

export async function mergeBackup(candidate: Backup) {
  const backup = validateBackup(candidate)
  return transact(['projects', 'entries', 'settings'], 'readwrite', async tx => {
    const current = await readData(tx)
    const plan = planMerge(current, backup)
    if (plan.conflicts.length) throw new Error('编号相同但内容不同，合并已取消：' + plan.conflicts.slice(0, 3).join('、'))
    await Promise.all([
      ...plan.projects.map(p => result(tx.objectStore('projects').add(p))),
      ...plan.entries.map(e => result(tx.objectStore('entries').add(e))),
    ])
    if (Object.keys(plan.styles).length) await updateAppearance(tx, a => ({ ...a, projects: { ...a.projects, ...plan.styles } }))
    const first = plan.projects.find(p => !p.archived)
    if (first && !current.preferences.selectedProjectId) await putPreferences(tx, { ...current.preferences, selectedProjectId: first.id })
    return { projects: plan.projects.length, entries: plan.entries.length }
  })
}

export async function exportLedgerBackup() {
  const backup = makeBackup(await readLedger())
  downloadBackup(backup)
  await transact(['settings'], 'readwrite', async tx => {
    await result(tx.objectStore('settings').put(backup.exportedAt, 'lastBackupAt'))
  })
}

export function setBackupReminders(enabled: boolean) {
  return transact(['settings'], 'readwrite', async tx => {
    await putPreferences(tx, { ...await preferencesOf(tx), backupReminders: enabled })
  })
}

export function deferBackupReminder() {
  return transact(['settings'], 'readwrite', async tx => {
    await result(tx.objectStore('settings').put(new Date().toISOString(), 'reminderDeferredAt'))
  })
}

export function deleteEmptyProject(id: string) {
  return transact(['projects', 'entries', 'settings'], 'readwrite', async tx => {
    await findProject(tx, id)
    const data = await readData(tx)
    if (data.entries.some(entry => entry.projectId === id)) throw new Error('该项目已有流水，请使用归档保留历史。')
    await result(tx.objectStore('projects').delete(id))
    if (data.preferences.selectedProjectId === id) await putPreferences(tx, {
      ...data.preferences, selectedProjectId: data.projects.find(p => p.id !== id && !p.archived)?.id ?? null,
    })
    if (data.appearance) {
      const projects = { ...data.appearance.projects }
      delete projects[id]
      await result(tx.objectStore('settings').put({ ...data.appearance, projects }, 'appearance'))
    }
  })
}

export function readRecoveryBackup(): Promise<Backup | null> {
  return transact(['recovery'], 'readonly', async tx => {
    return await result(tx.objectStore('recovery').get('before-restore')) ?? null
  })
}
import { validGoal } from '../utils/wealth.ts'
import type { WealthGoal } from '../types/index.ts'

export function updateWealth(change: Partial<WealthGoal>) {
  return transact(['settings'], 'readwrite', async tx => {
    const prefs = await preferencesOf(tx)
    const wealth = { ...prefs.wealth, ...change }
    if (!validGoal(wealth)) throw new Error('请检查目标金额、初始积累及起算日期。')
    await putPreferences(tx, { ...prefs, wealth })
  })
}
