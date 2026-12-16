import type { CreditPlanType, DebtInterestInfo } from '../../api/types'

export const planLabel = (plan: CreditPlanType, installments: number) =>
  plan === 'END_OF_MONTH' ? 'Trả cuối tháng' : plan === 'SEASON_END' ? 'Trả cuối vụ' : installments > 1 ? `Trả góp ${installments} kỳ` : 'Trả một lần sau 1 tháng'

/** "1,5%": rates are percent per month. */
export const formatRate = (rate: number) => `${rate.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`

/** Only a season-end debt, or one made before the plans existed, can be extended to another season. */
export const canExtendPlan = (interest?: DebtInterestInfo | null) => !interest?.planType || interest.planType === 'SEASON_END'

/** "Kỳ 2/6", empty for a debt that is paid once. */
export const installmentText = (interest?: DebtInterestInfo | null) =>
  interest?.planType && interest.installmentCount > 1 ? `Kỳ ${interest.installmentNumber}/${interest.installmentCount}` : ''
