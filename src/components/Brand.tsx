import { brandFile, defaultBrand, type BrandColor } from '../brand/icons'

export function BrandMark({ color = defaultBrand }: { color?: BrandColor }) {
  return <img className="brand-mark" src={import.meta.env.BASE_URL + brandFile(color)} alt="" width="40" height="40" />
}
