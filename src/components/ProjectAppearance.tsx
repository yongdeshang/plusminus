import { BookOpen, BriefcaseBusiness, ChartNoAxesCombined, Check, ChevronDown, Coffee, Folder, Gift, House, Pipette, Plane, ShoppingBag, Store } from 'lucide-react'
import { useId, type CSSProperties } from 'react'
import { projectColors, projectPresets, type ProjectIcon, type ProjectStyle } from '../utils/projectStyles'
import './ProjectAppearance.css'

const icons = { coffee: Coffee, briefcase: BriefcaseBusiness, store: Store, house: House, book: BookOpen,
  plane: Plane, gift: Gift, chart: ChartNoAxesCombined, bag: ShoppingBag, folder: Folder }
const iconNames: Record<ProjectIcon, string> = { coffee: '咖啡杯', briefcase: '公文包', store: '店铺', house: '房屋',
  book: '书本', plane: '飞机', gift: '礼物', chart: '折线图', bag: '购物袋', folder: '文件夹' }

export function ProjectMark({ value, size = 17 }: { value: ProjectStyle; size?: number }) {
  const Icon = icons[value.icon]
  return <span className="project-mark" aria-hidden="true" style={{ '--project-color': value.color } as CSSProperties}><Icon size={size} /></span>
}

export function ProjectPresets({ selected, onSelect }: {
  selected?: string; onSelect: (preset: typeof projectPresets[number]) => void
}) {
  return <fieldset className="project-presets"><legend>项目类型</legend>
    <div className="preset-grid">{projectPresets.map(preset => <button type="button" key={preset.icon}
      aria-pressed={selected === preset.name} onClick={() => onSelect(preset)}>
      <ProjectMark value={preset} /><span>{preset.name}</span>
    </button>)}</div>
  </fieldset>
}

export function ProjectStylePicker({ value, onChange }: { value: ProjectStyle; onChange: (style: ProjectStyle) => void }) {
  const id = useId()
  return <details className="project-style-picker">
    <summary><ProjectMark value={value} /><span>自定义图标与颜色</span><ChevronDown size={15} /></summary>
    <fieldset><legend>图标</legend><div className="glyph-options">{projectPresets.map(({icon}) => {
      const Icon = icons[icon]
      return <button key={icon} type="button" aria-label={iconNames[icon]} title={iconNames[icon]} aria-pressed={icon === value.icon}
        onClick={() => onChange({ ...value, icon })}><Icon size={18} /></button>
    })}</div></fieldset>
    <fieldset><legend>颜色</legend><div className="color-options">
      {projectColors.map(color => <button key={color.value} type="button" aria-label={color.name} title={color.name}
        aria-pressed={color.value === value.color} onClick={() => onChange({ ...value, color: color.value })}>
        <i style={{ backgroundColor: color.value }}>{value.color === color.value && <Check size={13} />}</i>
      </button>)}
      <label className="custom-color" htmlFor={id} title="自选颜色"><Pipette size={16} /><input id={id} type="color" aria-label="自选颜色"
        value={value.color} onChange={event => onChange({ ...value, color: event.target.value })} /></label>
    </div></fieldset>
  </details>
}
