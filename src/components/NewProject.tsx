import { useState, type FormEvent } from 'react'
import { createProject } from '../database'
import { MAX_PROJECT_NAME_LENGTH } from '../utils/ledger'
import Dialog from './Dialog'
import { ProjectPresets, ProjectStylePicker } from './ProjectAppearance'
import { defaultProjectStyle, type ProjectStyle } from '../utils/projectStyles'

export default function NewProject({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [presetName, setPresetName] = useState('')
  const [style, setStyle] = useState<ProjectStyle>(defaultProjectStyle)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      await createProject(name.trim(), style)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '未能保存项目，请重试。')
      setBusy(false)
    }
  }
  return (
    <Dialog title="新建项目" onClose={onClose}>
      <form className="project-form" onSubmit={submit}>
        <label htmlFor="new-project-name">项目名称</label>
        <input id="new-project-name" className="field" autoFocus required maxLength={MAX_PROJECT_NAME_LENGTH} value={name}
          onChange={event => setName(event.target.value)} placeholder="请输入项目名称" autoComplete="off" />
        <ProjectPresets selected={presetName} onSelect={preset => {
          if (!name.trim() || name === presetName) setName(preset.name)
          setPresetName(preset.name)
          setStyle({ icon: preset.icon, color: preset.color, category: preset.name })
        }} />
        <ProjectStylePicker value={style} onChange={setStyle} />
        {error && <p role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={!name.trim() || busy}>创建项目</button>
      </form>
    </Dialog>
  )
}
