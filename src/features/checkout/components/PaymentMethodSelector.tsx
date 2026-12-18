import { useEffect, useState } from 'react'
import { creditApi } from '../../../api/creditApi'
import { Link } from 'react-router-dom'
import type { CreditPlanChoice, CreditPlanQuote, MyCreditSummary } from '../../../api/types'
import CreditPlanPicker from './CreditPlanPicker'
import { formatVnd } from '../../../data/format'
import { STORE } from '../../../config/store'
import { usePermissions } from '../../../context/PermissionContext'
import PermissionAction from '../../../components/auth/PermissionAction'

export type PaymentMethod = 'payos' | 'credit'

interface PaymentMethodSelectorProps {
  paymentMethod: PaymentMethod
  onPaymentMethodChange: (method: PaymentMethod) => void
  total: number
  creditPlan: CreditPlanChoice | null
  onCreditPlanChange: (value: CreditPlanChoice | null) => void
  /** Changes when the server said the terms are no longer those shown: a new quote is loaded. */
  quoteVersion: number
}

export default function PaymentMethodSelector({
  paymentMethod,
  onPaymentMethodChange,
  total,
  creditPlan,
  onCreditPlanChange,
  quoteVersion,
}: PaymentMethodSelectorProps) {
  const { hasPermission } = usePermissions()
  const canReadCredit = hasPermission('MY_CREDIT.READ')
  const canPay = hasPermission('MY_PAYMENTS.CREATE')
  // The credit line comes from the server (GET /api/me/credit); 404 means the farmer has no credit profile. The server checks
  // it again when the order is created, so this only decides what the page offers.
  const [credit, setCredit] = useState<MyCreditSummary | null>(null)
  const [creditState, setCreditState] = useState<'loading' | 'ready' | 'none'>('loading')
  const [quote, setQuote] = useState<CreditPlanQuote | null>(null)
  const [quoteFailed, setQuoteFailed] = useState(false)
  const [quoteRetry, setQuoteRetry] = useState(0)

  useEffect(() => {
    let cancelled = false
    if (!canReadCredit) {
      setCredit(null)
      setCreditState('none')
      return
    }
    setCreditState('loading')
    creditApi.getMyCredit()
      .then((summary) => {
        if (cancelled) return
        setCredit(summary)
        setCreditState('ready')
      })
      .catch(() => {
        if (!cancelled) setCreditState('none')
      })
    return () => {
      cancelled = true
    }
  }, [canReadCredit])

  const creditActive = canReadCredit && creditState === 'ready' && credit?.status?.toUpperCase() === 'ACTIVE'
  const availableCredit = creditActive && credit ? credit.availableCredit : 0
  const notEnough = creditActive && total > availableCredit
  const overdue = quote?.reasonCode === 'OVERDUE_DEBT' ? quote.overdueAmount : 0
  const isCreditDisabled = !creditActive || notEnough || (quote !== null && !quote.eligible)

  // The plans for this order's amount. Another amount or other terms mean another schedule, so the choice starts again.
  useEffect(() => {
    let cancelled = false
    setQuote(null)
    setQuoteFailed(false)
    onCreditPlanChange(null)
    if (!creditActive || notEnough || total <= 0) return
    creditApi
      .quotePlans(total)
      .then((result) => !cancelled && setQuote(result))
      .catch(() => !cancelled && setQuoteFailed(true))
    return () => {
      cancelled = true
    }
  }, [creditActive, notEnough, total, quoteVersion, quoteRetry, onCreditPlanChange])

  // A credit choice that stopped being possible (smaller limit, bigger cart) goes back to payOS.
  useEffect(() => {
    if (creditState !== 'loading' && paymentMethod === 'credit' && isCreditDisabled && canPay) onPaymentMethodChange('payos')
    if (paymentMethod === 'payos' && !canPay && creditActive && !isCreditDisabled) onPaymentMethodChange('credit')
  }, [creditState, paymentMethod, isCreditDisabled, onPaymentMethodChange, canPay, creditActive])

  return (
    <div className="bg-white border border-brand-dark/10 p-5 sm:p-6">
      <div className="flex items-center gap-2.5 pb-4 border-b border-brand-dark/10 mb-4">
        <div className="w-8 h-8 rounded-full bg-brand-dark text-white flex items-center justify-center text-sm">
          3
        </div>
        <h2 className="text-base font-helvetica-neue tracking-tight text-brand-dark">
          Phương thức thanh toán
        </h2>
      </div>
      <div className="space-y-4">
        {!canPay && !canReadCredit && <p className="text-sm text-brand-dark/65">Bác chưa được cấp quyền sử dụng phương thức thanh toán. Vui lòng liên hệ cửa hàng để được hỗ trợ.</p>}
        <PermissionAction codes={['MY_PAYMENTS.CREATE']}><div
          className={`p-4 bg-white ${
            paymentMethod === 'payos' ? 'border border-brand-dark' : 'border border-brand-dark/10'
          }`}
        >
          <label onClick={() => onPaymentMethodChange('payos')} className="flex items-center justify-between cursor-pointer">
            <div className="flex items-center gap-3">
              <input
                readOnly
                checked={paymentMethod === 'payos'}
                className="text-brand-dark focus:ring-0 w-4 h-4 accent-brand-dark"
                name="payment_method"
                type="radio"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-brand-dark">Thanh toán trực tuyến (payOS)</span>
                  <span className="px-2 py-0.5 rounded-full bg-brand-light text-brand-green text-[10px] tracking-wide ">
                    Khuyên dùng
                  </span>
                </div>
                <p className="text-[11px] text-brand-dark/50 mt-0.5">
                  Chuyển hướng an toàn đến cổng thanh toán payOS (VietQR / Napas 247).
                </p>
              </div>
            </div>
            <span className="material-symbols-outlined text-brand-green text-[22px]">qr_code_2</span>
          </label>
          {paymentMethod === 'payos' && (
            <div className="mt-4 pt-4 border-t border-brand-dark/10 bg-brand-cream p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
              <div className="flex-1 space-y-2 text-xs w-full text-center sm:text-left">
                <p className="text-brand-dark/80 text-sm font-medium">Bác sẽ được chuyển hướng sang cổng thanh toán an toàn của payOS.</p>
                <p className="text-brand-dark/60 mt-1">Hệ thống sẽ tự động tạo mã QR chính xác số tiền {formatVnd(total)} và tự động đối soát ngay lập tức.</p>
              </div>
            </div>
          )}
        </div></PermissionAction>
        <PermissionAction codes={['MY_CREDIT.READ']}><div
          className={`p-4 transition-colors ${isCreditDisabled ? 'bg-brand-light/30' : 'bg-brand-light/60'} ${
            paymentMethod === 'credit'
              ? 'border border-brand-dark'
              : 'border border-brand-dark/10'
          }`}
        >
          <label className={`flex items-start justify-between ${isCreditDisabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
            <div className="flex items-start gap-3">
              <input
                checked={paymentMethod === 'credit'}
                onChange={() => onPaymentMethodChange('credit')}
                disabled={isCreditDisabled}
                className="text-brand-dark focus:ring-0 mt-0.5 w-4 h-4 accent-brand-dark disabled:opacity-50"
                name="payment_method"
                type="radio"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-brand-dark">Ghi vào Sổ nợ ({STORE.shortName})</span>
                </div>
                <p className="text-xs text-brand-dark/60 mt-1">
                  Nhận hàng trước, trả sau: cuối tháng, trả góp hằng tháng hoặc cuối vụ.
                </p>
                {creditState === 'loading' && (
                  <p className="mt-2 text-[11px] text-brand-dark/60">Đang tải hạn mức...</p>
                )}
                {creditState !== 'loading' && !creditActive && (
                  <p className="mt-2 text-[11px] text-rose-600">
                    {/* A paused or locked profile is not the same as never having been given one. */}
                    {credit?.status?.toUpperCase() === 'SUSPENDED'
                      ? `* Mua chịu của bác đang tạm dừng. Liên hệ ${STORE.shortName} để mở lại; trong lúc chờ bác vẫn thanh toán ngay được.`
                      : credit?.status?.toUpperCase() === 'BLOCKED'
                        ? `* Mua chịu của bác đã bị khóa. Liên hệ ${STORE.shortName} để được hỗ trợ.`
                        : `* Bác chưa được cấp hạn mức mua chịu. Liên hệ ${STORE.shortName} để được cấp.`}
                  </p>
                )}
                {creditActive && credit && (
                  <>
                    <div className="mt-2 text-[11px] text-brand-dark/60 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>
                        Hạn mức khả dụng: <strong className="text-brand-dark font-helvetica-neue">{formatVnd(availableCredit)}</strong>
                      </span>
                      {notEnough ? (
                        <span className="text-rose-600 font-medium bg-rose-50 px-1.5 py-0.5 border border-rose-200">Không đủ hạn mức</span>
                      ) : (
                        overdue === 0 && <span className="text-brand-green">Đủ điều kiện mua chịu</span>
                      )}
                    </div>
                    {overdue > 0 && (
                      <p role="status" className="text-[13px] text-rose-700 mt-1.5 leading-relaxed">
                        Bác đang có {formatVnd(overdue)} nợ quá hạn{quote?.overdueCreditBlockDays ? ` hơn ${quote.overdueCreditBlockDays} ngày` : ''}. Bác trả xong phần này thì mua chịu tiếp được, hoặc gọi cửa hàng để được xem xét.{' '}
                        <Link to="/debt" className="underline underline-offset-4">Xem Sổ nợ</Link>
                      </p>
                    )}
                    {notEnough && (
                      <p className="text-[11px] text-rose-600 mt-1.5">
                        * Đơn hàng ({formatVnd(total)}) vượt quá hạn mức công nợ còn lại của bác. Vui lòng thanh toán một phần nợ cũ hoặc chọn hình thức thanh toán khác.
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
            <span className="material-symbols-outlined text-brand-green text-[22px]">credit_score</span>
          </label>
          {paymentMethod === 'credit' && !isCreditDisabled && (
            quote ? (
              <CreditPlanPicker quote={quote} value={creditPlan} onChange={onCreditPlanChange} />
            ) : quoteFailed ? (
              <p role="alert" className="mt-4 text-[14px] text-rose-700">
                Chưa tải được các cách trả.{' '}
                <button type="button" onClick={() => setQuoteRetry((n) => n + 1)} className="min-h-[44px] underline underline-offset-4">Tải lại</button>
              </p>
            ) : (
              <p role="status" className="mt-4 text-[14px] text-text-secondary">Đang tải các cách trả...</p>
            )
          )}
        </div></PermissionAction>
      </div>
    </div>
  )
}
