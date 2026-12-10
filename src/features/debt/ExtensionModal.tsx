import { useState } from 'react'
import { usePermissions } from '../../context/PermissionContext'
import { formatVnd } from '../../data/format'
import { debtApi } from '../../api/debtApi'
import { describeApiError } from '../../api/client'
import type { DebtEntryListItem } from '../../api/types'
import Modal from '../../components/ui/Modal'
import { EXTENSION_REASONS, formatDate } from './debtLabels'

interface ExtensionModalProps {
  entry: DebtEntryListItem
  onClose: () => void
  /** Called after the store has the request, so the page can reload. */
  onRequested: (entry: DebtEntryListItem) => void
}

const MIN_NOTE = 5

// The farmer only asks. The store decides: it moves the due date to a later season, or answers no with a reason.
export default function ExtensionModal({ entry, onClose, onRequested }: ExtensionModalProps) {
  const { hasPermission } = usePermissions()
  const [reasonCode, setReasonCode] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (!hasPermission('MY_DEBT.DISPUTE')) return
    if (!reasonCode) return setError('Bác vui lòng chọn lý do xin gia hạn.')
    if (note.trim().length < MIN_NOTE) return setError(`Bác vui lòng mô tả rõ hơn một chút (ít nhất ${MIN_NOTE} ký tự) để đại lý xem xét.`)
    setSubmitting(true)
    setError(null)
    try {
      await debtApi.requestExtension(entry.id, { reasonCode, note: note.trim() })
      onRequested(entry)
    } catch (err) {
      setError(describeApiError(err, 'Không gửi được yêu cầu. Bác vui lòng thử lại.'))
      setSubmitting(false)
    }
  }

  return (
    <Modal
      title="Xin gia hạn khoản nợ"
      icon="event_repeat"
      onClose={onClose}
      busy={submitting}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={submitting} className="focus-ring min-h-[44px] px-6 rounded-full border border-brand-dark/30 text-[15px] text-text-primary hover:bg-brand-light disabled:opacity-45 transition-colors">
            Hủy
          </button>
          <button type="button" onClick={submit} disabled={submitting} className="focus-ring min-h-[44px] px-6 rounded-full bg-brand-dark hover:opacity-90 disabled:opacity-60 text-white text-[15px] transition-opacity">
            {submitting ? 'Đang gửi…' : 'Gửi yêu cầu'}
          </button>
        </>
      }
    >
      <div className="space-y-5 text-[15px]">
        <div className="p-4 bg-white border border-brand-dark/15 rounded-[var(--radius-surface)] space-y-1">
          <div className="flex justify-between items-center gap-3">
            <span className="text-text-secondary">
              Khoản nợ: <strong className="text-text-primary font-medium">{entry.orderNumber ?? entry.entryNumber}</strong>
            </span>
            <strong className="text-lg font-medium text-text-primary whitespace-nowrap">{formatVnd(entry.outstandingAmount)}</strong>
          </div>
          <p className="text-text-secondary">Hạn trả hiện tại: {formatDate(entry.dueDate)}</p>
        </div>

        <div>
          <label htmlFor="extension-reason" className="block text-text-primary mb-2">Lý do xin gia hạn</label>
          <select
            id="extension-reason"
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value)}
            disabled={submitting}
            className="focus-ring w-full min-h-[52px] rounded-[var(--radius-input)] border border-brand-dark/25 bg-white px-4 text-base text-text-primary hover:border-brand-dark/60 focus:border-brand-dark transition-colors"
          >
            <option value="">-- Chọn lý do --</option>
            {EXTENSION_REASONS.map((r) => (
              <option key={r.code} value={r.code}>{r.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="extension-note" className="block text-text-primary mb-2">Bác nói rõ hơn</label>
          <textarea
            id="extension-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Ruộng bị ngập, xin dời trả sang vụ sau..."
            rows={4}
            maxLength={500}
            disabled={submitting}
            className="focus-ring w-full rounded-[var(--radius-input)] border border-brand-dark/25 bg-white px-4 py-3 text-base text-text-primary placeholder:text-text-muted hover:border-brand-dark/60 focus:border-brand-dark transition-colors resize-none"
          />
          <p className="mt-2 text-text-secondary leading-relaxed">
            Đây chỉ là lời xin. Đại lý sẽ xem và báo lại cho bác: đồng ý dời hạn sang vụ sau, hoặc nói rõ vì sao chưa được. Trong lúc chờ, hạn trả cũ vẫn được giữ.
          </p>
        </div>

        {error && <p role="alert" className="text-status-error">{error}</p>}
      </div>
    </Modal>
  )
}
