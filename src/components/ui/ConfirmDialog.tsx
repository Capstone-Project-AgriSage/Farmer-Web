import { useState, type ReactNode } from 'react'
import Modal from './Modal'
import { describeApiError } from '../../api/client'

interface ConfirmDialogProps {
  title: string
  /** Material Symbols name shown before the title. */
  icon?: string
  /** Red confirm button and icon, for actions that cannot be undone. */
  danger?: boolean
  confirmLabel: string
  busyLabel?: string
  cancelLabel?: string
  children?: ReactNode
  /** Runs the action. Throw to keep the dialog open and show the error inside it; the caller closes it on success. */
  onConfirm: () => Promise<void>
  onClose: () => void
  /** Turns a failure into the text shown in the dialog. */
  describeError?: (err: unknown) => string
}

/** Replaces window.confirm: says what will happen, keeps the farmer on the page while it runs, and shows failures in place. */
export default function ConfirmDialog({
  title,
  icon = 'help',
  danger = false,
  confirmLabel,
  busyLabel = 'Đang xử lý…',
  cancelLabel = 'Quay lại',
  children,
  onConfirm,
  onClose,
  describeError = (err) => describeApiError(err, 'Không thực hiện được. Bác thử lại sau.'),
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
    } catch (err) {
      setError(describeError(err) || 'Không thực hiện được. Bác thử lại sau.')
      setBusy(false)
    }
  }

  return (
    <Modal
      title={title}
      icon={icon}
      iconClassName={danger ? 'text-status-error' : 'text-brand-green'}
      onClose={onClose}
      busy={busy}
      width={480}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className="focus-ring min-h-[44px] px-6 rounded-full border border-brand-dark/30 text-[15px] text-text-primary hover:bg-brand-light disabled:opacity-45 transition-colors">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={busy}
            className={`focus-ring min-h-[44px] px-6 rounded-full text-white text-[15px] font-medium hover:opacity-90 disabled:opacity-60 transition-opacity ${danger ? 'bg-status-error' : 'bg-brand-dark'}`}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-[15px] leading-relaxed text-text-secondary">
        {children}
        {error && (
          <p role="alert" className="rounded-xl bg-status-error-surface px-4 py-3 text-status-error">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
