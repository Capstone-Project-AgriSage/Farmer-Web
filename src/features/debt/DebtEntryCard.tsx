import PermissionAction from '../../components/auth/PermissionAction'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatVnd } from '../../data/format'
import { debtApi } from '../../api/debtApi'
import { describeApiError } from '../../api/client'
import type { DebtEntryDetail, DebtEntryListItem, DebtExtensionRequest } from '../../api/types'
import { DueStateBadge } from './DebtDueGroups'
import { canExtendPlan, installmentText, planLabel } from './creditPlanLabels'
import { ACTION_LABEL, ENTRY_STATUS, REASON_CODE_LABEL, SOURCE_LABEL, TONE_CLASSES, TRANSACTION_LABEL, canDispute, formatDate } from './debtLabels'

interface DebtEntryCardProps {
  entry: DebtEntryListItem
  onDispute: (entry: DebtEntryListItem) => void
  /** The farmer's latest request to extend this debt, if any. */
  extension?: DebtExtensionRequest | null
  onRequestExtension: (entry: DebtEntryListItem) => void
}

export default function DebtEntryCard({ entry, onDispute, extension, onRequestExtension }: DebtEntryCardProps) {
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<DebtEntryDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const base = ENTRY_STATUS[entry.status] ?? { label: entry.status, tone: 'neutral' as const }
  // The server also says PARTIALLY_PAID when only a return or a reduction lowered the balance; do not claim a payment.
  const status = entry.status === 'PARTIALLY_PAID' && entry.totalPaid === 0 ? { label: 'Đã giảm một phần', tone: base.tone } : base
  const isDisputed = entry.status === 'DISPUTED'
  const isClosed = entry.status === 'PAID' || entry.status === 'CANCELLED'
  const extensionPending = extension?.status === 'PENDING'
  const extensionRejected = extension?.status === 'REJECTED'
  const extensionClosed = extension?.status === 'CLOSED'
  // Returns, reductions and write-offs lower the debt without a payment: original + interest = paid + reduced + outstanding.
  const reduced = entry.reducedAmount ?? Math.max(0, entry.originalAmount - entry.totalPaid - entry.outstandingAmount)
  const interest = entry.interest
  const installment = installmentText(interest)
  const upcoming = interest?.upcomingInterest ?? 0

  const toggle = async () => {
    const next = !open
    setOpen(next)
    if (!next || detail) return
    setLoading(true)
    setError(null)
    try {
      setDetail(await debtApi.getEntry(entry.id))
    } catch (err) {
      setError(describeApiError(err, 'Không tải được chi tiết khoản nợ.'))
    } finally {
      setLoading(false)
    }
  }

  // The list reloads by itself; an open card reloads its history with it.
  useEffect(() => {
    if (!open || !detail) return
    let cancelled = false
    debtApi.getEntry(entry.id).then((next) => !cancelled && setDetail(next)).catch(() => {})
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry])

  const detailFigures: [string, number][] = detail
    ? [
        ['Giá trị hàng đã giao', detail.fulfillmentValue],
        ['Trừ vào tiền đã trả trước', detail.prepaymentAppliedAmount],
        ['Số nợ ban đầu', detail.originalAmount],
      ]
    : []

  return (
    <article
      className={`border rounded-[var(--radius-surface)] ${
        isDisputed ? 'border-status-warning/40 bg-status-warning-surface' : isClosed ? 'border-brand-dark/10 bg-brand-light' : 'border-brand-dark/15 bg-white'
      }`}
    >
      <div className="p-5 md:p-6 flex flex-col md:flex-row md:items-start justify-between gap-5">
        <div className="space-y-3 min-w-0">
          <div className="flex items-center gap-x-3 gap-y-2 flex-wrap">
            <h3 className="text-xl font-medium tracking-tight text-text-primary">{entry.orderNumber ?? entry.entryNumber}</h3>
            {installment && <span className="text-lg text-text-primary">{installment}</span>}
            {entry.orderNumber && <span className="text-[15px] text-text-secondary">(mã nợ {entry.entryNumber})</span>}
            <span className={`px-3 py-0.5 rounded-full border text-[13px] font-medium ${TONE_CLASSES[status.tone]}`}>{status.label}</span>
            {entry.isOverdue && !isClosed && (
              <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full border border-status-warning/50 bg-status-warning-surface text-status-warning text-[13px] font-medium">
                <span className="material-symbols-outlined" style={{ fontSize: 16 }} aria-hidden="true">
                  schedule
                </span>
                Đã qua hạn {entry.overdueDays} ngày
              </span>
            )}
          </div>
          {!isClosed && entry.dueState && !(entry.dueState === 'OVERDUE' && entry.isOverdue) && (
            <div className="flex items-center gap-2 flex-wrap">
              <DueStateBadge state={entry.dueState} />
              {entry.isRolledOver && (
                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full border border-blue-200 bg-blue-50 text-blue-800 text-[13px] font-medium">
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }} aria-hidden="true">
                    sync
                  </span>
                  Đã gia hạn {entry.rolloverCount} lần
                </span>
              )}
            </div>
          )}
          {extensionPending && (
            <p className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-blue-200 bg-blue-50 text-blue-800 text-[14px]" role="status">
              <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">hourglass_top</span>
              Đã gửi yêu cầu gia hạn ngày {formatDate(extension!.requestedAt)}, đại lý đang xem xét
            </p>
          )}
          {extensionClosed && (
            <p className="text-[15px] text-text-secondary leading-relaxed">
              Yêu cầu gia hạn ngày {formatDate(extension!.requestedAt)} đã tự đóng vì khoản nợ không còn tiền phải trả.
            </p>
          )}
          {extensionRejected && !isClosed && (
            <p className="text-[15px] text-text-secondary leading-relaxed">
              Đại lý chưa đồng ý gia hạn lần xin ngày {formatDate(extension!.requestedAt)}.
              {extension!.decisionNote ? <> Lý do: <strong className="text-text-primary font-medium">{extension!.decisionNote}</strong></> : null}
            </p>
          )}
          <p className="text-[15px] text-text-secondary leading-relaxed">
            Hạn trả: <strong className="text-text-primary font-medium">{formatDate(entry.dueDate)}</strong> · Ngày ghi nợ: {formatDate(entry.createdAt)} · {SOURCE_LABEL[entry.sourceType] ?? entry.sourceType}
            {interest?.planType && <> · {planLabel(interest.planType, interest.installmentCount)}</>}
          </p>
          {!isClosed && upcoming > 0 && (
            <p className="text-[15px] text-text-secondary leading-relaxed">
              Đến hạn bác trả <strong className="text-text-primary font-medium">{formatVnd(entry.outstandingAmount + upcoming)}</strong>, trong đó {formatVnd(upcoming)} là lãi chưa tới ngày tính.
            </p>
          )}
          {(entry.collectionSeason || (entry.originalDueDate && entry.originalDueDate.slice(0, 10) !== entry.dueDate.slice(0, 10))) && (
            <p className="text-[15px] text-text-secondary leading-relaxed">
              {entry.collectionSeason && <>Thu theo vụ: <strong className="text-text-primary font-medium">{entry.collectionSeason.name}</strong></>}
              {entry.originalDueDate && entry.originalDueDate.slice(0, 10) !== entry.dueDate.slice(0, 10) && <>{entry.collectionSeason ? ' · ' : ''}Hạn ban đầu: {formatDate(entry.originalDueDate)}</>}
            </p>
          )}
        </div>

        <div className="shrink-0 md:text-right">
          <p className="text-[13px] uppercase tracking-[0.16em] text-text-secondary">Còn nợ</p>
          <p className="mt-1 text-2xl font-light tracking-tight text-text-primary">{formatVnd(entry.outstandingAmount)}</p>
          <dl className="mt-1 space-y-0.5 text-[15px] text-text-secondary">
            <div><dt className="inline">Tiền hàng: </dt><dd className="inline text-text-primary">{formatVnd(entry.originalAmount)}</dd></div>
            {interest && interest.interestAmount > 0 && <div><dt className="inline">Lãi trong kỳ: </dt><dd className="inline text-text-primary">{formatVnd(interest.interestAmount)}</dd></div>}
            {interest && interest.overdueInterestAmount > 0 && <div className="text-status-warning"><dt className="inline">Lãi trả trễ: </dt><dd className="inline">{formatVnd(interest.overdueInterestAmount)}</dd></div>}
            {entry.totalPaid > 0 && <div className="text-primary-dark"><dt className="inline">Đã trả: </dt><dd className="inline">{formatVnd(entry.totalPaid)}</dd></div>}
            {reduced > 0 && <div><dt className="inline" title="Trả hàng, giảm nợ hoặc xóa nợ">Đã giảm: </dt><dd className="inline text-text-primary">{formatVnd(reduced)}</dd></div>}
          </dl>
        </div>
      </div>

      <div className="px-5 md:px-6 py-3 border-t border-brand-dark/10 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={`entry-${entry.id}`}
          className="focus-ring inline-flex items-center gap-1.5 min-h-[44px] text-[15px] text-text-primary hover:underline underline-offset-4"
        >
          <span className="material-symbols-outlined" style={{ fontSize: 22 }} aria-hidden="true">
            {open ? 'expand_less' : 'expand_more'}
          </span>
          {open ? 'Ẩn chi tiết' : 'Xem chi tiết'}
        </button>
        <div className="flex flex-wrap items-center gap-3">
        {canDispute(entry.status) && !extensionPending && entry.outstandingAmount > 0 && canExtendPlan(interest) && (
          <PermissionAction codes={["MY_DEBT.DISPUTE"]}><button
            type="button"
            onClick={() => onRequestExtension(entry)}
            className="focus-ring min-h-[44px] px-5 rounded-full border border-brand-dark/30 text-[15px] text-text-primary hover:bg-brand-light transition-colors"
          >
            Xin gia hạn
          </button></PermissionAction>
        )}
        {canDispute(entry.status) && (
          <PermissionAction codes={["MY_DEBT.DISPUTE"]}><button
            type="button"
            onClick={() => onDispute(entry)}
            className="focus-ring min-h-[44px] px-5 rounded-full border border-brand-dark/30 text-[15px] text-text-primary hover:bg-brand-light transition-colors"
          >
            Khiếu nại
          </button></PermissionAction>
        )}
        </div>
      </div>

      {open && (
        <div id={`entry-${entry.id}`} className="px-5 md:px-6 pb-6 pt-5 border-t border-brand-dark/10 space-y-6 text-[15px]">
          {loading && (
            <p className="text-text-secondary" role="status">
              Đang tải chi tiết…
            </p>
          )}
          {error && (
            <p role="alert" className="text-status-error">
              {error}
            </p>
          )}
          {detail && (
            <>
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {detailFigures.map(([label, value]) => (
                  <div key={label} className="p-4 bg-brand-light border border-brand-dark/10 rounded-[var(--radius-surface)]">
                    <dt className="text-text-secondary">{label}</dt>
                    <dd className="mt-1 text-lg font-medium text-text-primary">{formatVnd(value)}</dd>
                  </div>
                ))}
              </dl>

              {detail.orderId && (
                <Link to={`/orders/${detail.orderId}`} className="focus-ring inline-flex items-center gap-1.5 min-h-[44px] text-text-primary hover:underline underline-offset-4">
                  Xem đơn hàng {detail.orderNumber}
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              )}

              {detail.actions.length > 0 && (
                <div>
                  <h4 className="text-[13px] uppercase tracking-[0.16em] text-text-secondary mb-3">Phản hồi và xử lý</h4>
                  <ul className="space-y-3">
                    {detail.actions.map((action) => (
                      <li key={action.id} className="p-4 border border-brand-dark/15 bg-white rounded-[var(--radius-surface)]">
                        <div className="flex justify-between gap-3 flex-wrap">
                          <strong className="font-medium text-text-primary">{ACTION_LABEL[action.actionType] ?? action.actionType}</strong>
                          <span className="text-text-secondary">{formatDate(action.createdAt)}</span>
                        </div>
                        {action.reasonCode && <p className="mt-1 text-text-secondary">Lý do: {REASON_CODE_LABEL[action.reasonCode] ?? action.reasonCode}</p>}
                        {action.reason && <p className="mt-1 text-text-secondary">{action.reason}</p>}
                        {action.adjustmentAmount != null && <p className="mt-1 text-text-secondary">Giảm: {formatVnd(action.adjustmentAmount)}</p>}
                        {action.newDueDate && (
                          <p className="mt-1 text-text-secondary">
                            Hạn trả mới: {formatDate(action.newDueDate)}
                            {action.oldDueDate ? ` (trước đó ${formatDate(action.oldDueDate)})` : ''}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h4 className="text-[13px] uppercase tracking-[0.16em] text-text-secondary mb-3">Biến động của khoản nợ</h4>
                {detail.transactions.length === 0 ? (
                  <p className="text-text-secondary">Chưa có biến động.</p>
                ) : (
                  <ul className="divide-y divide-brand-dark/10 border border-brand-dark/15 bg-white rounded-[var(--radius-surface)]">
                    {detail.transactions.map((tx) => (
                      <li key={tx.id} className="p-4 flex justify-between items-center gap-4">
                        <div>
                          <p className="text-text-primary">{TRANSACTION_LABEL[tx.transactionType] ?? tx.transactionType}</p>
                          <p className="text-text-secondary">
                            {formatDate(tx.occurredAt)}
                            {tx.note ? ` · ${tx.note}` : ''}
                          </p>
                        </div>
                        <strong className={`text-lg font-medium whitespace-nowrap ${tx.amountDelta < 0 ? 'text-primary-dark' : 'text-text-primary'}`}>
                          {tx.amountDelta > 0 ? '+' : ''}
                          {formatVnd(tx.amountDelta)}
                        </strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </article>
  )
}
