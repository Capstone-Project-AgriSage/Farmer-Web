import { api } from './client'
import type { AllocationPreview, DebtAccount, DebtPrepayPreview, DebtExtensionRequest, DebtEntryDetail, DebtEntryListItem, DebtEntryStatus, DebtStatement, DueState, PagedResult } from './types'

export interface MyDebtEntriesQuery {
  status?: DebtEntryStatus
  collectionSeasonId?: string
  orderId?: string
  dueState?: DueState
  page?: number
  pageSize?: number
}

// FLOW_3 §6-7. Everything here is the farmer's own debt; the server never accepts another farmer's id.
export const debtApi = {
  // 404 when the farmer has no credit profile and so no debt account: callers treat that as "no debt book".
  getAccount: () => api<DebtAccount>('/api/me/debt'),

  getEntries: (params: MyDebtEntriesQuery = {}) => {
    const search = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') search.append(key, String(value))
    })
    const qs = search.toString()
    return api<PagedResult<DebtEntryListItem>>(`/api/me/debt-entries${qs ? `?${qs}` : ''}`)
  },

  getEntry: (id: string) => api<DebtEntryDetail>(`/api/me/debt-entries/${id}`),

  getOpenEntries: async (): Promise<DebtEntryListItem[]> => {
    const entries = new Map<string, DebtEntryListItem>()
    for (let page = 1; ; page++) {
      const result = await debtApi.getEntries({ pageSize: 100, page })
      for (const entry of result.items) {
        if (entry.outstandingAmount > 0 && entry.status !== 'PAID' && entry.status !== 'CANCELLED') entries.set(entry.id, entry)
      }
      if (page >= result.totalPages) return [...entries.values()]
      if (result.items.length === 0) throw new Error('Không tải đủ danh sách khoản nợ. Vui lòng thử lại.')
    }
  },

  // Opening balance, movements and closing balance of a period (at most 366 days), from the store's ledger.
  getStatement: (fromDate: string, toDate: string, signal?: AbortSignal) =>
    api<DebtStatement>(`/api/me/debt/statement?${new URLSearchParams({ fromDate, toDate })}`, { signal }),

  // The store reviews it and either keeps the amount, adjusts it, or cancels the entry; payments are not blocked meanwhile.
  dispute: (id: string, reason: string) => api<DebtEntryDetail>(`/api/me/debt-entries/${id}/dispute`, {
    method: 'POST',
    body: JSON.stringify({ reason })
  }),

  // The farmer asks the store to extend a debt; one open request per entry.
  requestExtension: (id: string, body: { reasonCode: string; note: string }) => api<DebtExtensionRequest>(`/api/me/debt-entries/${id}/extension-requests`, {
    method: 'POST',
    body: JSON.stringify(body)
  }),

  // The farmer's own requests, newest first.
  getExtensionRequests: () => api<DebtExtensionRequest[]>('/api/me/debt/extension-requests'),

  // Which entries an online repayment of `amount` would settle, oldest due date first.
  previewAllocation: (amount: number, allocations?: { debtEntryId: string; amount: number }[]) => {
    const params = new URLSearchParams({ amount: String(amount) })
    for (const part of allocations ?? []) {
      params.append('entryIds', part.debtEntryId)
      params.append('parts', String(part.amount))
    }
    return api<AllocationPreview>(`/api/me/debt/allocation-preview?${params}`)
  },

  // Paying part of one entry early: how much goes to interest and principal, and the interest saved by the due dates.
  prepayPreview: (id: string, amount: number) => api<DebtPrepayPreview>(`/api/me/debt-entries/${id}/prepay-preview?amount=${amount}`)
}
