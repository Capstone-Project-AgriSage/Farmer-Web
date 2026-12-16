import { api } from './client'
import type { CreditPlanQuote, MyCreditSummary, MyCurrentSeason } from './types'

export const creditApi = {
  // 404 when the farmer has no credit profile — callers treat that as "no credit".
  getMyCredit: () => api<MyCreditSummary>('/api/me/credit'),

  // The ways to pay a credit order of this amount, with their dates and interest.
  quotePlans: (amount: number) => api<CreditPlanQuote>('/api/me/credit-plans/quote', { method: 'POST', body: JSON.stringify({ amount }) }),

  // The season (and expected due date) a credit order placed today would get. Only an estimate: the real date is set on delivery.
  getCurrentSeason: () => api<MyCurrentSeason>('/api/me/crop-seasons/current'),
}
