import { useState } from 'react'
import type { FormEvent } from 'react'
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Check, ChevronRight, ListOrdered, Plus } from 'lucide-react'
import { ProjectMark, ProjectPresets, ProjectStylePicker } from '../../components/ProjectAppearance'
import { projectStyleFor, type ProjectStyle } from '../../utils/projectStyles'
import NewProject from '../../components/NewProject'
import { archiveProject, deleteEmptyProject, moveProject, renameProject } from '../../database'
import Dialog from '../../components/Dialog'
import type { Project } from '../../types'
import { MAX_PROJECT_NAME_LENGTH } from '../../utils/ledger'
import { SettingsHeader } from './SettingsHeader'

type Editor = { projectId: string; name: string; style: ProjectStyle }

interface Props {
  projects: Project[]
  occupied: Set<string>
  styles?: Record<string, ProjectStyle>
  onBack: () => void
  notify: (message: string) => void
}

export default function ProjectManagement({ projects, styles, occupied, onBack, notify }: Props) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [creating, setCreating] = useState(false)
  const [sorting, setSorting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const ordered = [...projects].sort((a, b) => a.sortOrder - b.sortOrder)
  const active = ordered.filter(project => !project.archived)
  const archived = ordered.filter(project => project.archived)
  const current = projects.find(project => project.id === editor?.projectId)

  function openEditor(project: Project) {
    setError('')
    setDeleting(false)
    setEditor({ projectId: project.id, name: project.name, style: projectStyleFor(styles, project.id) })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!editor || busy || !editor.name.trim()) return
    setBusy(true)
    setError('')
    try {
      await renameProject(editor.projectId, editor.name.trim(), editor.style)
      notify('已保存项目')
      setEditor(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  async function toggleArchive(project: Project) {
    if (busy) return
    setBusy(true)
    try {
      await archiveProject(project.id, !project.archived)
      notify(project.archived ? '项目已恢复，可继续记账' : '项目已归档，历史流水已保留')
      setEditor(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '项目状态更新失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  async function move(id: string, delta: -1 | 1) {
    if (busy) return
    setBusy(true)
    try {
      await moveProject(id, delta)
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : '排序失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  if (editor) return (
    <>
      <SettingsHeader title="编辑项目" onBack={() => setEditor(null)} disabled={busy} />
      <form className="pm-set-form" onSubmit={save}>
        <label className="pm-set-label" htmlFor="settings-project-name">项目名称</label>
        <input id="settings-project-name" className="pm-set-input" value={editor.name} onChange={event => setEditor({ ...editor, name: event.target.value })} placeholder="请输入项目名称" maxLength={MAX_PROJECT_NAME_LENGTH} required autoFocus autoComplete="off" />
        <ProjectPresets selected={editor.style.category} onSelect={preset => setEditor({
          ...editor, style: { icon: preset.icon, color: preset.color, category: preset.name },
        })} />
        <ProjectStylePicker value={editor.style} onChange={style => setEditor({ ...editor, style })} />
        {error && <p className="pm-set-error" role="alert">{error}</p>}
        <div className="pm-set-action-pair">
          <button type="button" className="pm-set-secondary" disabled={busy} onClick={() => setEditor(null)}>取消</button>
          <button type="submit" className="pm-set-solid" disabled={busy || !editor.name.trim()}>保存修改</button>
        </div>
      </form>
      {current && (
        <section className="pm-set-section">
          {!occupied.has(current.id) && <button className="pm-set-row" onClick={() => setDeleting(true)}>删除空项目</button>}
          {deleting && <Dialog title="删除空项目？" onClose={() => { if (!busy) setDeleting(false) }}>
            <p>将永久删除「{current.name}」。归档可以保留项目供以后使用。</p>
            <div className="pm-set-action-pair"><button className="btn" disabled={busy} onClick={() => setDeleting(false)}>取消</button>
              <button className="btn btn-primary" disabled={busy} onClick={async () => {
                setBusy(true)
                try { await deleteEmptyProject(current.id); setEditor(null); notify('已删除空项目') }
                catch (cause) { setError(cause instanceof Error ? cause.message : '删除失败') }
                finally { setBusy(false); setDeleting(false) }
              }}>确认删除项目</button></div>
          </Dialog>}
          <button type="button" className="pm-set-row" onClick={() => void toggleArchive(current)} disabled={busy}>
            {current.archived ? <ArchiveRestore /> : <Archive />}
            <span className="pm-set-row-label">{current.archived ? '恢复项目' : '归档项目'}</span>
            <ChevronRight className="pm-set-chevron" />
          </button>
          <p className="pm-set-help">{current.archived ? '恢复后可再次选择此项目记账。' : '归档后，历史流水和统计仍可在账本中查看。'}</p>
        </section>
      )}
    </>
  )

  function projectList(list: Project[], label: string) {
    return <section className="pm-set-section" aria-label={label}>
      <h2 className="pm-set-subtitle">{label}<span>{list.length}</span></h2>
      {list.map((project, index) => sorting ? (
        <div key={project.id} className="pm-set-row pm-set-sort-row">
          <ProjectMark value={projectStyleFor(styles, project.id)} /><span className="pm-set-row-label">{project.name}</span>
          <div className="pm-set-sort-buttons">
            <button type="button" className="pm-set-icon-button" disabled={busy || index === 0} aria-label={`上移 ${project.name}`} onClick={() => void move(project.id, -1)}><ArrowUp /></button>
            <button type="button" className="pm-set-icon-button" disabled={busy || index === list.length - 1} aria-label={`下移 ${project.name}`} onClick={() => void move(project.id, 1)}><ArrowDown /></button>
          </div>
        </div>
      ) : (
        <button type="button" className="pm-set-row" key={project.id} onClick={() => openEditor(project)}>
          <ProjectMark value={projectStyleFor(styles, project.id)} /><span className="pm-set-row-label">{project.name}</span><ChevronRight className="pm-set-chevron" />
        </button>
      ))}
      {list.length === 0 && <p className="pm-set-empty">{archived.length ? '所有项目均已归档。' : '创建第一个项目，即可开始记账。'}</p>}
    </section>
  }

  return (
    <>
      <SettingsHeader title="项目管理" onBack={onBack} />
      <div className="pm-set-toolbar">
        <button className="pm-set-text-button" type="button" onClick={() => setCreating(true)}><Plus />新建项目</button>
        {(active.length > 1 || archived.length > 1) && <button className="pm-set-text-button" type="button" onClick={() => setSorting(!sorting)}>{sorting ? <Check /> : <ListOrdered />}{sorting ? '完成排序' : '调整排序'}</button>}
      </div>
      {projectList(active, '使用中')}
      {archived.length > 0 && projectList(archived, '已归档')}
      {creating && <NewProject onClose={() => setCreating(false)} />}
    </>
  )
}
