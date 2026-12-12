import type { Appearance, Backup, Entry, LedgerData, Preferences, Project } from '../types/index.ts'
import { brandColors } from '../brand/icons.ts'
import { validProjectStyle } from './projectStyles.ts'
import { appVersion } from '../version.ts'
import { formatAmount, localDate, newestFirst, validAmount, validName, validTimestamp } from './ledger.ts'

export function makeBackup(data: LedgerData): Backup {
  return {
    format: 'plusminus-ledger',
    version: 1,
    appVersion,
    exportedAt: new Date().toISOString(),
    projects: data.projects,
    entries: data.entries,
    preferences: data.preferences,
    ...(data.appearance && { appearance: data.appearance }),
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isProject(value: unknown): value is Project {
  return isObject(value) && isId(value.id) && validName(value.name)
    && validTimestamp(value.createdAt) && typeof value.archived === 'boolean'
    && typeof value.sortOrder === 'number' && Number.isSafeInteger(value.sortOrder) && value.sortOrder >= 0
}

function isEntry(value: unknown): value is Entry {
  return isObject(value) && isId(value.id) && isId(value.projectId)
    && validAmount(value.amountCents) && typeof value.note === 'string'
    && validTimestamp(value.occurredAt) && validTimestamp(value.createdAt) && validTimestamp(value.updatedAt)
    && value.updatedAt >= value.createdAt
}

function isPreferences(value: unknown): value is Preferences {
  if (isObject(value) && value.wealth !== undefined && !validGoal(value.wealth)) return false
  return isObject(value) && (value.selectedProjectId === null || isId(value.selectedProjectId))
    && (value.backupReminders === undefined || typeof value.backupReminders === 'boolean')
    && (value.theme === 'light' || value.theme === 'dark' || value.theme === 'system')
}

function isAppearance(value: unknown, projectIds: Set<string>): value is Appearance {
  return isObject(value) && typeof value.brand === 'string' && Object.hasOwn(brandColors, value.brand)
    && isObject(value.projects) && Object.entries(value.projects).every(([id, style]) => projectIds.has(id) && validProjectStyle(style))
}

export function validateBackup(value: unknown): Backup {
  if (!isObject(value) || value.format !== 'plusminus-ledger' || value.version !== 1
    || (value.appVersion !== undefined && (typeof value.appVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(value.appVersion)))
    || !validTimestamp(value.exportedAt)) {
    throw new Error('请选择加减 V1 导出的 JSON 备份文件')
  }
  if (!Array.isArray(value.projects) || !value.projects.every(isProject)
    || !Array.isArray(value.entries) || !value.entries.every(isEntry) || !isPreferences(value.preferences)) {
    throw new Error('备份数据不完整，或包含无效的项目、金额、日期或偏好')
  }
  const { projects, entries, preferences } = value
  const projectIds = new Set(projects.map(project => project.id))
  if (projectIds.size !== projects.length || new Set(entries.map(entry => entry.id)).size !== entries.length
    || new Set(projects.map(project => project.sortOrder)).size !== projects.length) {
    throw new Error('备份中存在重复的项目编号、排序值或流水编号')
  }
  if (entries.some(entry => !projectIds.has(entry.projectId))) throw new Error('部分流水缺少所属项目')
  if (preferences.selectedProjectId !== null
    && !projects.some(project => project.id === preferences.selectedProjectId && !project.archived)) {
    throw new Error('备份中选中的项目不存在或已归档')
  }
  const appearance = value.appearance
  if (appearance !== undefined && !isAppearance(appearance, projectIds)) throw new Error('备份中的图标或配色信息无效')
  return { format: value.format, version: value.version, exportedAt: value.exportedAt, projects, entries, preferences,
    ...(typeof value.appVersion === 'string' && { appVersion: value.appVersion }),
    ...(appearance && { appearance }) }
}

export function parseBackup(json: string): Backup {
  let value: unknown
  try {
    value = JSON.parse(json.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('文件内容不是有效的 JSON')
  }
  return validateBackup(value)
}

function csvText(text: string): string {
  // Text fields remain literal when opened in a spreadsheet.
  const literal = /^\s*[=+@-]|^[\t\r\n]/u.test(text) ? "'" + text : text
  return '"' + literal.replaceAll('"', '""') + '"'
}

export function toCsv(data: LedgerData): string {
  const names = new Map(data.projects.map(project => [project.id, project.name]))
  const rows = ['日期时间,项目,收支方向,金额（元）,备注']
  for (const entry of [...data.entries].sort(newestFirst)) {
    const date = new Date(entry.occurredAt)
    const time = date.toTimeString().slice(0, 8)
    rows.push([
      localDate(date) + ' ' + time,
      csvText(names.get(entry.projectId) ?? ''),
      entry.amountCents > 0 ? '收入' : '支出',
      formatAmount(entry.amountCents).replaceAll(',', '').replace('−', '-'),
      csvText(entry.note),
    ].join(','))
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}

export function downloadFile(filename: string, text: string, mime: string): void {
  const href = URL.createObjectURL(new Blob([text], { type: mime }))
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 60_000)
}

export function downloadBackup(backup: Backup) {
  const stamp = new Date(backup.exportedAt)
  const time = stamp.toTimeString().slice(0, 8).replaceAll(':', '')
  downloadFile('PlusMinus-Backup-' + localDate(stamp) + '-' + time + '.json', JSON.stringify(backup, null, 2), 'application/json')
}
import { validGoal } from './wealth.ts'
