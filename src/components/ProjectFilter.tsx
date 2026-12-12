import { ChevronDown } from 'lucide-react'
import type { Project } from '../types'

export default function ProjectFilter({ projects, selected, label, onChange }: {
  projects: Project[]
  selected?: Project
  label: string
  onChange: (id: string) => void
}) {
  return (
    <label className="cash-picker">
      <span>{selected?.name ?? '全部项目'}</span><ChevronDown size={14} />
      <select aria-label={label} value={selected?.id ?? ''} onChange={event => onChange(event.target.value)}>
        <option value="">全部项目</option>
        {projects.map(project => (
          <option key={project.id} value={project.id}>{project.name}{project.archived ? '（已归档）' : ''}</option>
        ))}
      </select>
    </label>
  )
}
