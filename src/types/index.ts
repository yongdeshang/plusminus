import type { BrandColor } from '../brand/icons.ts'
import type { ProjectStyle } from '../utils/projectStyles.ts'

export interface Appearance {
  brand: BrandColor
  projects: Record<string, ProjectStyle>
}

export type Theme = 'system' | 'light' | 'dark'
export type DateRange = 'month' | 'lastMonth' | 'year' | 'all' | 'custom'

export interface Project {
  id: string
  name: string
  createdAt: string
  sortOrder: number
  archived: boolean
}

export interface Entry {
  id: string
  projectId: string
  amountCents: number
  note: string
  occurredAt: string
  createdAt: string
  updatedAt: string
}

export interface EntryInput {
  projectId: string
  amountCents: number
  note: string
  occurredAt?: string
}

export interface Preferences {
  wealth?: WealthGoal
  backupReminders?: boolean
  selectedProjectId: string | null
  theme: Theme
}

export interface WealthGoal {
  enabled: boolean
  hidden: boolean
  target: number
  initial: number
  start: string
}

export interface LedgerData {
  lastBackupAt?: string
  reminderDeferredAt?: string
  appearance?: Appearance
  projects: Project[]
  entries: Entry[]
  preferences: Preferences
}

export interface Backup extends LedgerData {
  appVersion?: string
  format: 'plusminus-ledger'
  version: 1
  exportedAt: string
}
