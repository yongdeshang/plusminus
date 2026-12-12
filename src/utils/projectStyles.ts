export const projectPresets = [
  { name: '日常生活', icon: 'coffee', color: '#6f8067' },
  { name: '工作收入', icon: 'briefcase', color: '#516d87' },
  { name: '副业经营', icon: 'store', color: '#99764e' },
  { name: '家庭收支', icon: 'house', color: '#ad665e' },
  { name: '学习科研', icon: 'book', color: '#826b88' },
  { name: '旅行出行', icon: 'plane', color: '#547f7c' },
  { name: '人情往来', icon: 'gift', color: '#ad665e' },
  { name: '投资理财', icon: 'chart', color: '#6f8067' },
  { name: '购物消费', icon: 'bag', color: '#99764e' },
  { name: '其他项目', icon: 'folder', color: '#666862' },
] as const

export type ProjectIcon = typeof projectPresets[number]['icon']
export interface ProjectStyle { icon: ProjectIcon; color: string; category?: typeof projectPresets[number]['name'] }
export const defaultProjectStyle: ProjectStyle = { icon: 'folder', color: '#666862' }
export function projectStyleFor(styles: Record<string, ProjectStyle> | undefined, id: string): ProjectStyle {
  return styles && Object.hasOwn(styles, id) ? styles[id] : defaultProjectStyle
}
export const projectColors = [
  { name: '石墨', value: '#666862' }, { name: '砖红', value: '#ad665e' },
  { name: '赭棕', value: '#99764e' }, { name: '草绿', value: '#6f8067' },
  { name: '松青', value: '#547f7c' }, { name: '雾蓝', value: '#516d87' },
  { name: '灰紫', value: '#826b88' },
]

export function validProjectStyle(value: unknown): value is ProjectStyle {
  if (!value || typeof value !== 'object' || !('icon' in value) || !('color' in value)) return false
  return projectPresets.some(preset => preset.icon === value.icon)
    && (!('category' in value) || projectPresets.some(preset => preset.name === value.category))
    && typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color)
}
