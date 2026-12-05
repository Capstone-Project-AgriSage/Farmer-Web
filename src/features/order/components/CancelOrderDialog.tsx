import { useState } from 'react'
import Modal from '../../../components/ui/Modal'
import { ordersApi } from '../../../api/ordersApi'
import { describeApiError } from '../../../api/client'
import { formatVnd } from '../../../data/format'
import type { SettlementType } from '../../../api/types'

export interface CancellableOrder {
  id: string
  orderNumber: string
  totalAmount: number
  settlementType: SettlementType
  itemCount: number
}

interface CancelOrderDialogProps {
  order: CancellableOrder
  onClose: () => void
  /** Called after the store accepted the cancellation; the dialog is closed by the caller. */
  onCancelled: () => void
}

const REASONS = ['Đổi ý, không mua nữa', 'Đặt nhầm sản phẩm hoặc số lượng', 'Muốn đổi cách thanh toán hoặc nhận hàng', 'Lý do khác'] as const
const OTHER = 'Lý do khác'
// Sent when the farmer picks no reason, the same text the backend would record.
const DEFAULT_REASON = 'Người dùng hủy'

/** Confirms cancelling an order that the store has not confirmed yet, with an optional reason the store can read. */
export default function CancelOrderDialog({ order, onClose, onCancelled }: CancelOrderDialogProps) {
  const [reason, setReason] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    const text = reason === OTHER ? note.trim() || OTHER : reason ?? DEFAULT_REASON
    setBusy(true)
    setError(null)
    try {
      await ordersApi.cancelOrder(order.id, text)
      onCancelled()
    } catch (err) {
      setError(describeApiError(err, 'Không hủy được đơn hàng. Bác thử lại sau.'))
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Hủy đơn hàng này?"
      icon="cancel"
      iconClassName="text-status-error"
      onClose={onClose}
      busy={busy}
      width={520}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className="focus-ring min-h-[44px] px-6 rounded-full border border-brand-dark/30 text-[15px] text-text-primary hover:bg-brand-light disabled:opacity-45 transition-colors">
            Giữ đơn
          </button>
          <button type="button" onClick={submit} disabled={busy} className="focus-ring min-h-[44px] px-6 rounded-full bg-status-error hover:opacity-90 disabled:opacity-60 text-white text-[15px] font-medium transition-opacity">
            {busy ? 'Đang hủy…' : 'Hủy đơn'}
          </button>
        </>
      }
    >
      <div className="space-y-5 text-[15px] text-text-primary">
        <div className="flex items-start justify-between gap-4 rounded-xl bg-brand-light px-4 py-3">
          <div className="min-w-0">
            <p className="font-medium">{order.orderNumber}</p>
            <p className="mt-0.5 text-sm text-text-secondary">
              {order.itemCount} sản phẩm · {order.settlementType === 'CREDIT' ? 'Mua chịu' : 'Thanh toán ngay'}
            </p>
          </div>
          <p className="shrink-0 font-medium">{formatVnd(order.totalAmount)}</p>
        </div>

        <p className="leading-relaxed text-text-secondary">
          Cửa hàng chưa xác nhận đơn nên bác hủy được ngay. Đơn đã hủy thì không mở lại được, nếu vẫn cần hàng bác đặt đơn mới.{' '}
          {order.settlementType === 'CREDIT'
            ? 'Đơn mua chịu chỉ ghi nợ khi giao hàng, nên hủy bây giờ không ảnh hưởng công nợ của bác.'
            : 'Nếu bác đã thanh toán cho đơn này, cửa hàng sẽ hoàn lại tiền.'}
        </p>

        <fieldset disabled={busy}>
          <legend className="mb-2 font-medium">
            Lý do hủy <span className="font-normal text-text-secondary">(không bắt buộc)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <label key={r} className="cursor-pointer">
                <input type="radio" name="cancel-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="peer sr-only" />
                <span className="inline-flex min-h-[40px] items-center rounded-full border border-brand-dark/20 px-4 py-2 text-sm leading-snug transition-colors hover:border-brand-dark/50 peer-checked:border-brand-dark peer-checked:bg-brand-dark peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-green">
                  {r}
                </span>
              </label>
            ))}
          </div>
          {reason === OTHER && (
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Bác ghi ngắn lý do để cửa hàng biết"
              aria-label="Lý do khác"
              className="focus-ring mt-3 w-full rounded-xl border border-brand-dark/20 px-3 py-2 text-[15px]"
            />
          )}
        </fieldset>

        {error && (
          <p role="alert" className="rounded-xl bg-status-error-surface px-4 py-3 text-status-error">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
