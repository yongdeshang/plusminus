export const brandColors = {
  red:    { name: '百元红', base: '#b64944', lower: '#be5551', ink: '#fff6e6' },
  green:  { name: '伍拾绿', base: '#3d684f', lower: '#48755b', ink: '#faf7e9' },
  blue:   { name: '拾元蓝', base: '#466681', lower: '#52728d', ink: '#faf7ed' },
  purple: { name: '伍元紫', base: '#75516e', lower: '#825d7b', ink: '#fff4ed' },
  brown:  { name: '贰拾棕', base: '#926c4b', lower: '#9f7957', ink: '#fff5e6' },
  teal:   { name: '壹元青', base: '#717b60', lower: '#7d876b', ink: '#fff9e8' },
  black:  { name: '经典黑', base: '#292a29', lower: '#353634', ink: '#f8f6ed' },
  white:  { name: '素雅白', base: '#e5dfd4', lower: '#eee8dd', ink: '#3c3935' },
} as const

export type BrandColor = keyof typeof brandColors
export const brandVariants = Object.keys(brandColors) as BrandColor[]
export const installBrand: BrandColor = 'red'
export const defaultBrand: BrandColor = 'black'
export const brandFile = (color: BrandColor) => color === defaultBrand ? 'favicon.svg' : 'brand/' + color + '.svg'

// All renditions share the same silhouette, dividing curve and two independent strokes.
export function brandSvg(color: BrandColor, maskable = false) {
  const { base, lower, ink } = brandColors[color]
  const shape = 'M50 1C87 1 99 11 99 50S88 99 50 99 1 89 1 50 12 1 50 1Z'
  const background = maskable ? '<rect width="100" height="100"/>' : '<path d="' + shape + '"/>'
  const inset = maskable ? ' transform="translate(4 4) scale(.92)"' : ''
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
    + '<defs><clipPath id="edge">' + background + '</clipPath></defs>'
    + '<g clip-path="url(#edge)"><path fill="' + base + '" d="M0 0h100v100H0z"/>'
    + '<path fill="' + lower + '" d="M0 79C41 79 54 40 100 38V100H0Z"/></g>'
    + '<path' + inset + ' d="M22 34h25M34.5 21.5v25M57 73h25" fill="none" stroke="' + ink + '" stroke-width="7" stroke-linecap="round"/></svg>'
}
