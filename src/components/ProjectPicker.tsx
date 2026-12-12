import { useLayoutEffect, useRef, useState } from 'react'
import { Check, Layers2, Plus } from 'lucide-react'
import { selectProject } from '../database'
import type { Project } from '../types'
import NewProject from './NewProject'
import { ProjectMark } from './ProjectAppearance'
import { projectStyleFor, type ProjectStyle } from '../utils/projectStyles'

export default function ProjectPicker({ projects, styles, selected, onError }: { projects: Project[]; styles?: Record<string, ProjectStyle>; selected: string | null; onError: (message: string) => void }) {
  const [creating, setCreating] = useState(false)
  const options = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const strip = options.current
    const activeButton = strip?.querySelector('button[aria-pressed="true"]')
    if (!strip || !activeButton || strip.scrollWidth <= strip.clientWidth) return
    const bounds = strip.getBoundingClientRect()
    const button = activeButton.getBoundingClientRect()
    if (button.left < bounds.left || button.right > bounds.right) {
      strip.scrollLeft += button.left - bounds.left - 4
    }
  }, [selected])
  const active = projects.filter(project => !project.archived).sort((a, b) => a.sortOrder - b.sortOrder)
  return (
    <section className="project-picker" aria-label="选择项目">
      <div className="side-heading">
        <h2><Layers2 /><span className="project-desktop">我的项目</span><span className="project-mobile">选择项目</span></h2>
        <div className="project-actions">
          <a className="text-action" href="#projects">管理<span className="project-mobile">项目</span></a>
          <button className="text-action project-desktop" onClick={() => setCreating(true)}><Plus size={14} />新建项目</button>
        </div>
      </div>
      {active.length ? (
        <div className="project-options" ref={options}>
          {active.map(project => <button key={project.id} aria-pressed={selected === project.id} onClick={() => {
            void selectProject(project.id).catch(() => onError('未能切换项目，请重试。'))
          }}><ProjectMark size={16} value={projectStyleFor(styles, project.id)} /><span>{project.name}</span>{selected === project.id && <Check size={14} />}</button>)}
          <button className="project-mobile" aria-label="新建项目" onClick={() => setCreating(true)}><Plus size={18}/></button>
        </div>
      ) : <>
        <div className="project-mobile project-first">还没有项目<button aria-label="新建项目" onClick={() => setCreating(true)}>创建第一个项目</button></div>
        <button className="project-empty project-desktop" onClick={() => setCreating(true)}>
        <span className="add-tile"><Plus size={19} strokeWidth={1.5} /></span>
        <span><strong>创建第一个项目</strong><small>按项目记录每一笔收支</small></span>
      </button></>}
      {creating && <NewProject onClose={() => setCreating(false)} />}
    </section>
  )
}
