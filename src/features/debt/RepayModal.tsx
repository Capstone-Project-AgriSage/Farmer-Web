import { useEffect, useMemo, useRef, useState } from 'react'
import { formatVnd } from '../../data/format'
import { debtApi } from '../../api/debtApi'
import { ApiError, describeApiError } from '../../api/client'
import type { AllocationPreview, DebtEntryListItem, DebtPrepayPreview } from '../../api/types'
import { startDebtRepayment } from '../checkout/payos'
import Modal from '../../components/ui/Modal'
import MoneyInput from '../../components/ui/MoneyInput'
import { formatDate } from './debtLabels'
import { installmentText } from './creditPlanLabels'
import { usePermissions } from '../../context/PermissionContext'

interface RepayModalProps {
  /** The farmer's whole debt. */
  balance: number
  onClose: () => void
}

type Mode = 'OLDEST' | 'CHOOSE'

const isOpen = (e: DebtEntryListItem) => e.outstandingAmount > 0 && e.status !== 'PAID' && e.status !== 'CANCELLED'
const cap = (e: DebtEntryListItem) => e.outstandingAmount
// Plans whose interest runs month by month until the due date: paying part early saves the months not started yet.
const earnsMonthlyInterest = (e: DebtEntryListItem) => e.interest?.planType === 'SEASON_END' || e.interest?.planType === 'INSTALLMENTS'

/** "Trả bớt": what paying `amount` on this entry today saves in interest, asked after a short pause in typing. */
function PrepaySaving({ entry, amount }: { entry: DebtEntryListItem; amount: number }) {
  const [preview, setPreview] = useState<DebtPrepayPreview | null>(null)
  useEffect(() => {
    if (amount <= 0 || !earnsMonthlyInterest(entry)) return
    let cancelled = false
    const timer = setTimeout(() => {
      debtApi.prepayPreview(entry.id, amount).then((p) => !cancelled && setPreview(p)).catch(() => !cancelled && setPreview(null))
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [entry, amount])
  // A preview for an older amount is never shown.
  if (!preview || preview.entryId !== entry.id || preview.amount !== amount) return null
  return (
    <p className="basis-full text-sm text-text-secondary" data-testid={`prepay-saving-${entry.id}`}>
      {preview.toInterest > 0 && `${formatVnd(preview.toInterest)} trả lãi đã tính, ${formatVnd(preview.toPrincipal)} trừ vào tiền gốc. `}
      {preview.remainingTotal != null && <>Kỳ này còn {formatVnd(preview.remainingTotal)} (gốc {formatVnd(preview.remainingPrincipal)}, lãi {formatVnd(preview.remainingInterest)}). Lãi dự kiến cả khoản mua còn {formatVnd(preview.upcomingInterestAfter)}. </>}
      {preview.interestSaved > 0
        ? <>Trả hôm nay, bác bớt được khoảng <strong className="text-primary-dark font-medium">{formatVnd(preview.interestSaved)}</strong> tiền lãi các tháng sau.</>
        : 'Khoản trả này không làm giảm lãi các tháng sau (lãi tính theo tháng đã bắt đầu).'}
    </p>
  )
}

export default function RepayModal({ balance, onClose }: RepayModalProps) {
  const { hasPermission } = usePermissions()
  const maxPayable = balance
  const invalidBalance = !Number.isSafeInteger(balance) || balance < 0
  const [mode, setMode] = useState<Mode>('OLDEST')
  const [amount, setAmount] = useState(invalidBalance ? '' : String(maxPayable))
  const [result, setResult] = useState<{ key: string; data: AllocationPreview | null } | null>(null)
  const [retry, setRetry] = useState(0)
  const [entries, setEntries] = useState<DebtEntryListItem[] | null>(null)
  const [entriesError, setEntriesError] = useState(false)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const [error, setError] = useState<string | null>(null)

  const value = Number(amount)
  const oldestValid = Number.isInteger(value) && value > 0 && value <= maxPayable

  // The open debts, earliest due date first, for the "choose" mode. Loaded when the farmer first asks for it.
  useEffect(() => {
    if (mode !== 'CHOOSE' || entries || entriesError) return
    let cancelled = false
    debtApi
      .getOpenEntries()
      .then((items) => {
        if (cancelled) return
        setEntries(
          items
            .filter(isOpen)
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt)),
        )
      })
      .catch(() => !cancelled && setEntriesError(true))
    return () => {
      cancelled = true
    }
  }, [mode, entries, entriesError])

  // Choose mode: what is typed per entry, and what is wrong with it.
  const rows = useMemo(
    () =>
      (entries ?? []).map((e) => {
        const text = picked[e.id] ?? ''
        const n = Number(text)
        const problem = !Number.isSafeInteger(cap(e)) ? 'whole' : text === '' ? null : !Number.isSafeInteger(n) || n <= 0 ? 'whole' : n > cap(e) ? 'over' : null
        return { entry: e, text, n: text === '' || problem ? 0 : n, problem }
      }),
    [entries, picked],
  )
  const chosenTotal = rows.reduce((sum, r) => sum + r.n, 0)
  const chooseValid = rows.length > 0 && Number.isSafeInteger(chosenTotal) && chosenTotal > 0 && chosenTotal <= maxPayable && rows.every((r) => !r.problem)

  const valid = !invalidBalance && (mode === 'OLDEST' ? oldestValid : chooseValid)

  const selected = useMemo(() => rows.filter(r => r.n > 0).map(r => ({ debtEntryId: r.entry.id, amount: r.n })), [rows])
  const previewKey = JSON.stringify([mode, balance, mode === 'OLDEST' ? value : selected])
  const current = result?.key === previewKey ? result : null
  const preview = current?.data
  const reconciled = (!!preview &&
    preview.amount === (mode === 'OLDEST' ? value : chosenTotal) &&
    preview.unallocatedAmount === 0 &&
    preview.allocations.every(a => Number.isSafeInteger(a.allocatedAmount) && a.allocatedAmount > 0 &&
      a.allocatedAmount <= a.outstandingAmount) &&
    preview.allocations.reduce((sum, a) => sum + a.allocatedAmount, 0) === preview.amount &&
    new Set(preview.allocations.map(a => a.debtEntryId)).size === preview.allocations.length &&
    (mode === 'OLDEST' || (preview.allocations.length === selected.length && selected.every(part =>
      preview.allocations.some(a => a.debtEntryId === part.debtEntryId && a.allocatedAmount === part.amount)))))
  useEffect(() => {
    setResult(null)
    if (!valid) {
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      debtApi.previewAllocation(mode === 'OLDEST' ? value : chosenTotal, mode === 'OLDEST' ? undefined : selected)
        .then(data => !cancelled && setResult({ key: previewKey, data }))
        .catch(() => !cancelled && setResult({ key: previewKey, data: null }))
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [mode, value, valid, selected, chosenTotal, previewKey, retry])

  const submit = async () => {
    if (!valid || !reconciled || inFlight.current || !hasPermission('MY_PAYMENTS.CREATE')) return
    inFlight.current = true
    setSubmitting(true)
    setError(null)
    try {
      if (mode === 'CHOOSE') {
        const allocations = rows.filter((r) => r.n > 0).map((r) => ({ debtEntryId: r.entry.id, amount: r.n }))
        await startDebtRepayment(chosenTotal, allocations, preview?.accountVersion) // leaves for payOS; this page is gone after the redirect
      } else {
        await startDebtRepayment(value, undefined, preview?.accountVersion)
      }
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 503
          ? 'Cổng thanh toán payOS đang gián đoạn. Bác vui lòng thử lại sau.'
          : describeApiError(err, 'Không tạo được thanh toán. Bác vui lòng thử lại.'),
      )
      setSubmitting(false)
      inFlight.current = false
    }
  }

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => setMode(m)}
      disabled={submitting}
      className={`focus-ring min-h-[44px] px-4 rounded-full text-[15px] transition-colors ${
        mode === m ? 'bg-brand-dark text-white' : 'text-text-primary hover:bg-brand-light'
      }`}
    >
      {label}
    </button>
  )

  return (
    <Modal
      title="Trả nợ"
      icon="payments"
      onClose={() => { if (!inFlight.current) onClose() }}
      busy={submitting}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={submitting} className="focus-ring min-h-[44px] px-6 rounded-full border border-brand-dark/30 text-[15px] text-text-primary hover:bg-brand-light disabled:opacity-45 transition-colors">
            Hủy
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!valid || !reconciled || submitting}
            className="focus-ring min-h-[44px] px-6 rounded-full bg-brand-dark hover:bg-brand-green disabled:opacity-45 disabled:cursor-not-allowed text-white text-[15px] transition-colors inline-flex items-center gap-2"
          >
            <span className={`material-symbols-outlined ${submitting ? "animate-spin" : ""}`} style={{ fontSize: 20 }} aria-hidden="true">
              {submitting ? "progress_activity" : "send"}
            </span>
            {submitting ? "Đang chuyển sang payOS…" : "Thanh toán qua payOS"}
          </button>
        </>
      }
    >
      <div className="space-y-5 text-[15px]">
        {invalidBalance && <p role="alert" className="text-red-700">Dư nợ cần được cửa hàng đối soát về số tiền nguyên đồng trước khi thanh toán.</p>}
        <div className="p-4 bg-brand-light border border-brand-dark/15 rounded-[var(--radius-surface)] flex justify-between items-center">
          <span className="text-text-secondary">Tổng số tiền còn phải trả</span>
          <span className="text-xl font-medium text-text-primary">{formatVnd(balance)}</span>
        </div>

        <div role="tablist" aria-label="Cách trả nợ" className="inline-flex gap-1 p-1 rounded-full border border-brand-dark/20 bg-white">
          {tab('OLDEST', 'Trừ khoản đến hạn trước')}
          {tab('CHOOSE', 'Chọn khoản nợ')}
        </div>

        {mode === 'OLDEST' && (
          <>
            <div>
              <label htmlFor="repay-amount" className="block text-text-primary mb-2">Số tiền muốn trả (₫)</label>
              <MoneyInput
                id="repay-amount"
                value={amount}
                onChange={setAmount}
                aria-invalid={amount !== "" && !oldestValid}
                aria-describedby={amount !== "" && !oldestValid ? "repay-error" : undefined}
                className="focus-ring w-full min-h-[52px] rounded-[var(--radius-input)] border border-brand-dark/25 bg-white px-4 text-lg text-text-primary hover:border-brand-dark/60 focus:border-brand-dark transition-colors"
              />
              {amount !== "" && !oldestValid && (
                <p id="repay-error" role="alert" className="mt-2 text-[15px] text-status-error">
                  Nhập số tiền là số nguyên, lớn hơn 0 và không vượt quá {formatVnd(maxPayable)}.
                </p>
              )}
            </div>

            {preview && preview.allocations.length > 0 && (
              <div className="border border-brand-dark/15 bg-white rounded-[var(--radius-surface)] p-4">
                <p className="text-text-secondary mb-3">Khoản trả này sẽ trừ vào các khoản nợ theo hạn trả cũ nhất trước:</p>
                <ul className="space-y-2">
                  {preview.allocations.map((a) => (
                    <li key={a.debtEntryId} className="flex justify-between gap-3">
                      <span className="text-text-primary">
                        {a.entryNumber} · hạn {formatDate(a.dueDate)}
                      </span>
                      <strong className="text-primary-dark font-medium whitespace-nowrap">- {formatVnd(a.allocatedAmount)}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {mode === 'CHOOSE' && (
          <div>
            <p className="text-text-secondary mb-3">Bác nhập số tiền trả cho từng khoản. Tiền chỉ trừ vào đúng các khoản bác chọn.</p>
            {!entries && !entriesError && <p className="text-text-secondary">Đang tải các khoản nợ…</p>}
            {entriesError && (
              <p role="alert" className="text-status-error">
                Không tải được danh sách khoản nợ. Bác đóng cửa sổ rồi thử lại.
              </p>
            )}
            {entries && entries.length === 0 && <p className="text-text-secondary">Bác không còn khoản nợ nào để trả.</p>}
            {entries && entries.length > 0 && (
              <ul className="border border-brand-dark/15 bg-white rounded-[var(--radius-surface)] divide-y divide-brand-dark/10">
                {rows.map(({ entry, text, n, problem }) => {
                  const id = `repay-${entry.id}`
                  return (
                    <li key={entry.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <label htmlFor={id} className="block text-text-primary font-medium">{entry.entryNumber}</label>
                        <span className="text-text-secondary text-sm">
                          {[entry.orderNumber, installmentText(entry.interest)].filter(Boolean).map((text) => `${text} · `)}hạn {formatDate(entry.dueDate)} · còn {formatVnd(entry.outstandingAmount)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPicked((p) => ({ ...p, [entry.id]: String(cap(entry)) }))}
                          disabled={submitting || cap(entry) < 1}
                          className="focus-ring min-h-[44px] px-3 rounded-full text-sm text-primary-dark hover:bg-brand-light disabled:opacity-45"
                        >
                          Trả hết
                        </button>
                        <MoneyInput
                          id={id}
                          inputMode="numeric"
                          value={text}
                          disabled={submitting}
                          onChange={(digits) => setPicked((p) => ({ ...p, [entry.id]: digits }))}
                          aria-invalid={problem ? true : undefined}
                          aria-label={`Số tiền trả cho ${entry.entryNumber}`}
                          className={`focus-ring w-36 min-h-[44px] rounded-[var(--radius-input)] border bg-white px-3 text-right text-[16px] text-text-primary ${problem ? 'border-status-error' : 'border-brand-dark/25'}`}
                        />
                      </div>
                      {selected.length === 1 && !problem && <PrepaySaving entry={entry} amount={n} />}
                      {problem && (
                        <p role="alert" className="basis-full text-sm text-status-error">
                          {problem === 'over' ? `Không trả quá ${formatVnd(cap(entry))} cho khoản này.` : 'Nhập số tiền là số nguyên, lớn hơn 0.'}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="mt-3 flex justify-between items-baseline gap-3">
              <span className="text-text-secondary">Tổng bác trả lần này</span>
              <strong className="text-lg font-medium text-text-primary" data-testid="repay-total">{formatVnd(chosenTotal)}</strong>
            </div>
          </div>
        )}

        {preview && preview.allocations.length > 0 && preview.toPrincipal != null && preview.toInterest != null && preview.interestSaved != null && (
          <p aria-live="polite" className="text-sm">
            Trừ gốc {formatVnd(preview.toPrincipal)}, lãi trong kỳ {formatVnd(preview.toInterest - (preview.toOverdueInterest ?? 0))}, lãi quá hạn {formatVnd(preview.toOverdueInterest ?? 0)}.
            {' '}Lãi dự kiến tiết kiệm {formatVnd(preview.interestSaved)}.
          </p>
        )}
        <p className="flex items-start gap-3 text-text-secondary leading-relaxed">
          <span className="material-symbols-outlined text-primary-dark shrink-0" style={{ fontSize: 24 }} aria-hidden="true">
            qr_code_2
          </span>
          Bác sẽ được chuyển sang cổng payOS để quét mã VietQR. Muốn trả tiền mặt, bác đến quầy của đại lý để nhân viên ghi nhận.
        </p>

        {valid && !reconciled && (
          <div role="status" className="text-sm">
            {!current ? 'Đang kiểm tra số tiền trả nợ…' : <>
              Không xác nhận được cách phân bổ tiền. Vui lòng kiểm tra lại trước khi thanh toán.{' '}
              <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Thử lại</button>
            </>}
          </div>
        )}
        {error && (
          <p role="alert" className="text-status-error">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
