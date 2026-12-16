import PermissionAction from '../../../components/auth/PermissionAction'
import { useState } from 'react'
import { usePermissions } from '../../../context/PermissionContext'
import { ApiError, describeApiError } from '../../../api/client'
import type { OrderPaymentSummary, OrderResponse } from '../../../api/types'
import { formatVnd } from '../../../data/format'
import { startPayosPayment } from '../../checkout/payos'
import OrderCreditPlan from './OrderCreditPlan'
import { PAYMENT_METHOD, PAYMENT_STATUS, TONE_CLASSES, formatDateTime, labelOf } from '../orderLabels'

interface OrderPaymentPanelProps {
  order: Pick<OrderResponse, 'id' | 'status' | 'settlementType' | 'totalAmount' | 'creditPlan'>
  summary: OrderPaymentSummary | null
  /** Called after a 409 so the parent can reload the order and its payments. */
  onStale?: () => void
}

const CLOSED_STATUSES = ['CANCELLED', 'PARTIALLY_CANCELLED']

const REFUND_STATUS: Record<string, string> = {
  PENDING: 'cửa hàng sẽ liên hệ hoàn tiền',
  COMPLETED: 'đã hoàn tiền',
  FAILED: 'hoàn tiền chưa thành công, cửa hàng sẽ liên hệ lại',
  CANCELLED: 'đã huỷ yêu cầu hoàn tiền',
}

export default function OrderPaymentPanel({ order, summary, onStale }: OrderPaymentPanelProps) {
  const { hasPermission } = usePermissions()
  const [isPaying, setIsPaying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isCredit = order.settlementType === 'CREDIT'
  const isCancelled = order.status === 'CANCELLED'
  const remaining = summary?.remainingToPay ?? 0
  const canPay = !isCredit && summary !== null && remaining > 0 && !CLOSED_STATUSES.includes(order.status)

  const handlePay = async () => {
    if (!hasPermission('MY_PAYMENTS.CREATE')) return
    setIsPaying(true)
    setError(null)
    try {
      await startPayosPayment(order.id)
      // The browser is leaving for payOS; keep the button locked.
    } catch (err) {
      setIsPaying(false)
      if (err instanceof ApiError && err.status === 503) {
        setError('Thanh toán online đang gián đoạn. Bác vui lòng thử lại sau hoặc thanh toán tại cửa hàng.')
      } else {
        setError(describeApiError(err, 'Không tạo được link thanh toán.'))
        if (err instanceof ApiError && err.status === 409) onStale?.()
      }
    }
  }

  const visiblePayments = (summary?.payments ?? []).filter((p) => p.status !== 'CANCELLED')

  return (
    <div className="space-y-4">
      {isCancelled ? (
        <p className="text-sm text-brand-dark/70">
          Đơn đã huỷ, Bác không cần thanh toán thêm.
          {(summary?.refunds.length ?? 0) > 0 && ' Khoản đã trả sẽ được hoàn lại như bên dưới.'}
        </p>
      ) : isCredit && order.creditPlan ? (
        <OrderCreditPlan orderId={order.id} plan={order.creditPlan} cancelled={isCancelled} />
      ) : isCredit ? (
        <p className="text-sm text-brand-dark/70">
          Đơn mua chịu: khoản nợ chỉ được ghi vào Sổ nợ khi cửa hàng giao hàng cho Bác, tính theo số lượng thực giao.
        </p>
      ) : summary === null ? (
        <p className="text-sm text-brand-dark/50">Không tải được thông tin thanh toán.</p>
      ) : (
        // One row per figure: the panel is narrow and millions of đồng do not fit three columns.
        <dl className="space-y-1.5 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-brand-dark/55">Tổng đơn</dt>
            <dd className="font-medium text-brand-dark whitespace-nowrap">{formatVnd(summary.orderTotal)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-brand-dark/55">Đã thanh toán</dt>
            <dd className="font-medium text-brand-green whitespace-nowrap">{formatVnd(summary.paidAmount)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-brand-dark/55">Còn phải trả</dt>
            <dd className={`font-medium whitespace-nowrap ${remaining > 0 ? 'text-amber-700' : 'text-brand-dark'}`}>{formatVnd(remaining)}</dd>
          </div>
        </dl>
      )}

      {visiblePayments.length > 0 && (
        <ul className="divide-y divide-brand-dark/5 border border-brand-dark/5 rounded-xl bg-white text-[13px]">
          {visiblePayments.map((p) => {
            const st = labelOf(PAYMENT_STATUS, p.status)
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <div>
                  <span className="text-brand-dark font-medium">{p.paymentNumber}</span>
                  <span className="text-brand-dark/50"> · {PAYMENT_METHOD[p.paymentMethod] ?? p.paymentMethod}</span>
                  <div className="text-[11px] text-brand-dark/45">{formatDateTime(p.confirmedAt || p.initiatedAt)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-brand-dark">{formatVnd(p.amount)}</span>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] ${TONE_CLASSES[st.tone]}`}>{st.label}</span>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {(summary?.refunds.length ?? 0) > 0 && (
        <div className="text-[13px] text-brand-dark/70 bg-brand-cream/60 border border-brand-dark/5 rounded-xl p-3">
          <p className="font-medium text-brand-dark mb-1">Hoàn tiền</p>
          {summary!.refunds.map((r) => (
            <p key={r.id}>
              {r.refundNumber}: {formatVnd(r.amount)} — {REFUND_STATUS[r.status] ?? 'cửa hàng sẽ liên hệ hoàn tiền'}
            </p>
          ))}
        </div>
      )}

      {canPay && (
        <PermissionAction codes={["MY_PAYMENTS.CREATE"]}><button
          type="button"
          onClick={handlePay}
          disabled={isPaying}
          className="w-full sm:w-auto px-6 py-3 rounded-full bg-brand-dark text-white hover:bg-brand-green text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-wait"
        >
          <span className="material-symbols-outlined text-[18px]">{isPaying ? 'hourglass_empty' : 'qr_code_2'}</span>
          {isPaying ? 'Đang mở cổng thanh toán...' : `Thanh toán ${formatVnd(remaining)} qua payOS`}
        </button></PermissionAction>
      )}

      {error && (
        <p role="alert" className="text-[13px] text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
          {error}
        </p>
      )}
    </div>
  )
}
