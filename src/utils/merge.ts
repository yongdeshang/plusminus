import type { Backup, Entry, LedgerData, Project } from '../types/index.ts'
import { projectStyleFor } from './projectStyles.ts'

const entryFields: (keyof Entry)[] = ['projectId', 'amountCents', 'note', 'occurredAt', 'createdAt', 'updatedAt']
const projectFields: (keyof Project)[] = ['name', 'createdAt', 'archived']

export function planMerge(current: LedgerData, incoming: Backup) {
  const byProject = new Map(current.projects.map(project => [project.id, project]))
  const byEntry = new Map(current.entries.map(entry => [entry.id, entry]))
  const projects: Project[] = []
  const entries: Entry[] = []
  const conflicts: string[] = []
  let orderDifferences = 0
  let nextOrder = current.projects.reduce((max, project) => Math.max(max, project.sortOrder), -1)
  const used = new Set(current.projects.map(p => p.sortOrder))
  for (const project of [...incoming.projects].sort((a,b) => a.sortOrder - b.sortOrder)) {
    const prior = byProject.get(project.id)
    if (!prior) {
      nextOrder = nextOrder === Number.MAX_SAFE_INTEGER ? 0 : nextOrder + 1
      while (used.has(nextOrder)) nextOrder++
      used.add(nextOrder)
      projects.push({ ...project, sortOrder: nextOrder })
      continue
    }
    const storedStyle = projectStyleFor(current.appearance?.projects, project.id)
    const fileStyle = projectStyleFor(incoming.appearance?.projects, project.id)
    const alteredStyle = incoming.appearance?.projects && Object.hasOwn(incoming.appearance.projects, project.id)
      && (storedStyle.icon !== fileStyle.icon || storedStyle.color.toLowerCase() !== fileStyle.color.toLowerCase()
        || (fileStyle.category !== undefined && storedStyle.category !== fileStyle.category))
    if (projectFields.some(key => prior[key] !== project[key]) || alteredStyle) conflicts.push('项目「' + project.name + '」 · ' + project.id)
    if (prior.sortOrder !== project.sortOrder) orderDifferences++
  }
  for (const entry of incoming.entries) {
    const prior = byEntry.get(entry.id)
    if (!prior) entries.push(entry)
    else if (entryFields.some(key => entry[key] !== prior[key])) conflicts.push('流水 · ' + entry.id)
  }
  const styles = Object.fromEntries(projects.filter(project =>
    incoming.appearance?.projects && Object.hasOwn(incoming.appearance.projects, project.id)
  ).map(project => [project.id, projectStyleFor(incoming.appearance?.projects, project.id)]))
  return { projects, entries, styles, conflicts, orderDifferences }
}
