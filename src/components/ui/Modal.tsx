import { useDialogLayer } from './useDialogLayer'
import { useId, type ReactNode, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import './modal.css'

interface ModalProps {
  title: string
  /** Material Symbols name shown before the title. */
  icon?: string
  iconClassName?: string
  onClose: () => void
  /** While true the close button, Esc and the backdrop do nothing (a request is in flight). */
  busy?: boolean
  children: ReactNode
  footer?: ReactNode
  /** Largest panel width in px; defaults to the spacious 760px from modal.css. */
  width?: number
}

export default function Modal({ title, icon, iconClassName = 'text-primary-dark', onClose, busy = false, children, footer, width }: ModalProps) {
  const titleId = useId()
  const panelRef = useDialogLayer(true, onClose, busy, 'control')

  return createPortal(
    <div
      className="modal-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-lenis-prevent
        className="modal-panel fade-swap"
        style={width ? ({ '--modal-width': `${width}px` } as CSSProperties) : undefined}
      >
        <div className="modal-header flex items-center justify-between gap-4">
          <h2 id={titleId} className="flex items-center gap-2 text-lg font-medium text-text-primary">
            {icon && (
              <span className={`material-symbols-outlined ${iconClassName}`} style={{ fontSize: 24 }} aria-hidden="true">
                {icon}
              </span>
            )}
            {title}
          </h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Đóng" className="modal-close focus-ring">
            <span className="material-symbols-outlined" style={{ fontSize: 24 }} aria-hidden="true">
              close
            </span>
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
