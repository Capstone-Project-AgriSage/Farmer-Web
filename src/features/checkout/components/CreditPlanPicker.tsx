import type { CreditPlanChoice, CreditPlanOption, CreditPlanQuote, CreditPlanType } from '../../../api/types'
import { formatVnd } from '../../../data/format'
import PaymentSchedule from '../../debt/PaymentSchedule'
import { formatRate } from '../../debt/creditPlanLabels'
import { formatDate } from '../../debt/debtLabels'

interface CreditPlanPickerProps {
  quote: CreditPlanQuote
  value: CreditPlanChoice | null
  onChange: (value: CreditPlanChoice) => void
}

const PLANS: CreditPlanType[] = ['END_OF_MONTH', 'INSTALLMENTS', 'SEASON_END']
const TITLE: Record<CreditPlanType, string> = {
  END_OF_MONTH: 'Trả cuối tháng',
  INSTALLMENTS: 'Trả góp hằng tháng',
  SEASON_END: 'Trả cuối vụ',
}

const interestText = (option: CreditPlanOption) => (option.totalInterest > 0 ? `lãi ${formatVnd(option.totalInterest)}` : 'không lãi')

/** How a credit order is paid: three plans, the dates and money of the chosen one, and the farmer's consent to the terms. */
export default function CreditPlanPicker({ quote, value: selection, onChange }: CreditPlanPickerProps) {
  const value: CreditPlanChoice | null = selection?.termsKey === quote.termsKey ? selection
    : quote.plans.some((o) => o.available && o.plan === 'SEASON_END')
      ? { plan: 'SEASON_END', termsAccepted: false, termsKey: quote.termsKey } : null
  const open = (plan: CreditPlanType) => quote.plans.filter((option) => option.plan === plan && option.available)
  const chosen = value && quote.plans.find((o) => o.available && o.plan === value.plan && o.installments === (value.installments ?? 1))

  // Another plan means other money and dates: the consent is asked for again.
  const pick = (option: CreditPlanOption) =>
    onChange({
      plan: option.plan,
      installments: option.plan === 'INSTALLMENTS' ? option.installments : undefined,
      termsAccepted: false,
      termsKey: quote.termsKey,
    })

  const summary = (plan: CreditPlanType) => {
    const options = open(plan)
    if (!options.length) {
      return plan === 'SEASON_END' ? 'Hiện chưa có vụ nào đang nhận đơn.' : `Đơn từ ${formatVnd(quote.minInstallmentPrincipal * Math.min(...quote.plans.filter(o => o.plan === 'INSTALLMENTS').map(o => o.installments)))} mới trả góp được.`
    }
    if (plan === 'INSTALLMENTS') return `Chia ${options.map((o) => o.installments).join(', ')} kỳ, mỗi tháng trả một kỳ.`
    const [option] = options
    if (plan === 'SEASON_END')
      return `Trả dần lúc nào cũng được, hạn chót ngày ${formatDate(option.payments[0].dueDate)}${option.season ? ` (${option.season.name})` : ''}. Trả đủ vào hạn chót thì ${interestText(option)}.`
    return `Một lần, ngày ${formatDate(option.payments[0].dueDate)}, ${interestText(option)}.`
  }

  return (
    <div className="mt-4 border-t border-brand-dark/10 pt-4 space-y-5 text-text-primary">
      <fieldset className="min-w-0">
        <legend className="text-[15px] font-medium">Bác muốn trả theo cách nào?</legend>
        <div className="mt-3 divide-y divide-brand-dark/10 border border-brand-dark/15 bg-white">
          {PLANS.map((plan) => {
            const options = open(plan)
            const checked = chosen?.plan === plan
            return (
              <div key={plan}>
                <label className={`flex min-h-[56px] items-start gap-3 px-4 py-3 ${options.length ? 'cursor-pointer' : 'cursor-not-allowed text-text-secondary'}`}>
                  <input
                    type="radio"
                    name="credit_plan"
                    checked={checked}
                    disabled={!options.length}
                    onChange={() => pick(options[0])}
                    className="mt-1 h-4 w-4 shrink-0 accent-brand-dark"
                  />
                  <span>
                    <span className="block text-[15px]">{TITLE[plan]}</span>
                    <span className="block text-[14px] leading-relaxed text-text-secondary">{summary(plan)}</span>
                  </span>
                </label>
                {plan === 'INSTALLMENTS' && checked && (
                  <div className="flex flex-wrap gap-2 pb-4 pl-11 pr-4" role="group" aria-label="Số kỳ trả góp">
                    {options.map((option) => (
                      <button
                        key={option.installments}
                        type="button"
                        aria-pressed={chosen === option}
                        onClick={() => pick(option)}
                        className={`focus-ring min-h-[44px] rounded-full border px-4 text-[14px] transition-colors ${
                          chosen === option ? 'border-brand-dark bg-brand-dark text-white' : 'border-brand-dark/25 bg-white hover:border-brand-dark/60'
                        }`}
                      >
                        {option.installments} kỳ, {interestText(option)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </fieldset>

      {chosen && value && (
        <>
          <div>
            <h3 className="text-[15px] font-medium">Lịch trả dự kiến</h3>
            <p className="mt-1 text-[14px] leading-relaxed text-text-secondary">Tính như bác nhận hàng hôm nay. Ngày thật tính từ ngày bác nhận hàng.</p>
            <div className="mt-2">
              <PaymentSchedule rows={chosen.payments} caption="Lịch trả dự kiến" />
            </div>
          </div>

          <div>
            <h3 className="text-[15px] font-medium">Điều khoản mua chịu</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-text-secondary">
              {chosen.plan === 'END_OF_MONTH' ? (
                <li>Trả đúng hạn thì không mất lãi. Nhận hàng sau ngày {quote.cutoffDay ?? 20} thì hạn trả là cuối tháng sau.</li>
              ) : (
                <>
                  <li>
                    {quote.interestFreeMonths === 0 ? 'Tính lãi từ tháng đầu với mức' : `Miễn lãi ${quote.interestFreeMonths} tháng đầu, sau đó lãi`} {formatRate(quote.monthlyInterestRate)} một tháng trên tiền hàng còn nợ
                    {chosen.plan === 'INSTALLMENTS' ? ', cộng lại rồi chia đều cho các tháng tính lãi.' : '.'}
                  </li>
                  <li>Lãi tính theo tháng: tháng nào đã bắt đầu thì tính trọn tháng đó.</li>
                  {chosen.plan === 'SEASON_END'
                    ? <li>Bác trả dần lúc nào cũng được, mỗi lần bao nhiêu cũng được, miễn trả đủ trước hạn chót. Trả bớt sớm thì các tháng sau ít lãi hơn.</li>
                    : <li>Trả hết sớm thì không mất lãi của các tháng chưa tới.</li>}
                </>
              )}
              <li>
                Trả trễ thì phần trễ chịu lãi {formatRate(quote.overdueMonthlyRate)} một tháng, tính theo số ngày trễ.
                {quote.overdueCreditBlockDays ? ` Trễ quá ${quote.overdueCreditBlockDays} ngày thì bác trả xong phần trễ mới mua chịu tiếp được.` : ' Bác trả xong phần trễ mới mua chịu tiếp được.'}
              </li>
              <li>Trả lại hàng chỉ giảm tiền hàng; tiền lãi đã tính trước đó không hoàn lại.</li>
              <li>Đơn mua chịu chỉ giao một lần. Bác nhận bao nhiêu thì ghi nợ bấy nhiêu, phần không nhận sẽ hủy.</li>
            </ul>
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-start gap-3 border border-brand-dark/25 bg-white px-4 py-3">
            <input
              type="checkbox"
              checked={value.termsAccepted}
              onChange={(event) => onChange({ ...value, termsAccepted: event.target.checked })}
              className="mt-0.5 h-5 w-5 shrink-0 accent-brand-dark"
            />
            <span className="text-[15px] leading-relaxed">Tôi đã xem lịch trả và đồng ý điều khoản mua chịu này.</span>
          </label>
        </>
      )}
    </div>
  )
}
