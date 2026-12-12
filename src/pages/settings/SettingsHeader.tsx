import { useEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'

export function SettingsHeader({ title, onBack, disabled = false }: { title: string; onBack: () => void; disabled?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!document.activeElement?.matches('input,textarea')) heading.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [title])
  return <div className="pm-set-header">
    <button type="button" className="pm-set-back" disabled={disabled} aria-label="返回" onClick={onBack}><ArrowLeft /></button>
    <h1 ref={heading} tabIndex={-1}>{title}</h1>
  </div>
}
