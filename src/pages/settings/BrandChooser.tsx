import { useState } from 'react'
import { Check } from 'lucide-react'
import { BrandMark } from '../../components/Brand'
import { brandColors, brandVariants, type BrandColor } from '../../brand/icons'
import { setBrandColor } from '../../database'

export default function BrandChooser({ color, notify }: { color: BrandColor; notify: (message: string) => void }) {
  const [pending, setPending] = useState(false)
  async function choose(next: BrandColor) {
    if (next === color || pending) return
    setPending(true)
    try {
      await setBrandColor(next)
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : '图标配色保存失败，请重试。')
    } finally {
      setPending(false)
    }
  }
  return <>
    <div className="brand-preview"><BrandMark color={color} /><strong>加减</strong><span>{brandColors[color].name}</span></div>
    <section className="brand-choices" aria-label="应用图标">
      <h2>应用图标</h2>
      <div className="brand-grid">{brandVariants.map(variant =>
        <button key={variant} type="button" aria-pressed={color === variant} disabled={pending} onClick={() => void choose(variant)}>
          <span className="brand-sample"><BrandMark color={variant} />{variant === color && <i><Check size={11} /></i>}</span>
          <span>{brandColors[variant].name}</span>
        </button>
      )}</div>
    </section>
  </>
}
