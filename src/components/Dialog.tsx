import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export default function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    const previous = document.activeElement
    dialog?.showModal()
    const viewport = window.visualViewport
    const resize = () => {
      if (!viewport || viewport.scale !== 1) return
      dialog?.style.setProperty('--dialog-visible-height', Math.max(1, viewport.height - 24) + 'px')
    }
    resize()
    viewport?.addEventListener('resize', resize)
    return () => {
      viewport?.removeEventListener('resize', resize)
      dialog?.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog ref={ref} className="dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => {
        if (event.target !== ref.current) return
        const bounds = event.currentTarget.getBoundingClientRect()
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose()
      }}>
      <div className="dialog-heading"><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label="关闭弹窗" onClick={onClose}><X size={19} /></button></div>
      {children}
    </dialog>
  )
}
