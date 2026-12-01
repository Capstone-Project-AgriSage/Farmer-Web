import { api } from './client'
import type { Exchangeable, ExchangeRequest } from './exchangesApi'

export const returnStatus: Record<string, string> = { REQUESTED: 'Chờ duyệt', APPROVED: 'Đã duyệt', RECEIVED: 'Đã nhận hàng', INSPECTED: 'Đã kiểm tra', PARTIALLY_RESOLVED: 'Đang hoàn tiền', REFUND_PENDING: 'Chờ hoàn tiền', COMPLETED: 'Hoàn thành', REJECTED: 'Bị từ chối', CANCELLED: 'Đã hủy' }
export interface ReturnSummary { id: string; orderId: string; returnNumber: string; status: string; requestedAt: string; totalReturnAmount: number; totalRefundAmount: number }
export interface SalesReturn extends ReturnSummary {
  reasonSummary: string | null; totalDebtAdjustment: number
  items: { id: string; orderItemId: string; returnedBaseQuantity: number; conditionStatus: string; inspectionNote: string | null }[]
  refunds: { id: string; amount: number; status: string }[]
}
export const returnsApi = {
  returnable: (id: string) => api<Exchangeable>(`/api/me/orders/${id}/returnable`),
  list: (orderId: string, page: number) => api<{ items: ReturnSummary[]; totalPages: number }>(`/api/me/returns?orderId=${encodeURIComponent(orderId)}&page=${page}&pageSize=10`),
  get: (id: string) => api<SalesReturn>(`/api/me/returns/${id}`),
  create: (orderId: string, reasonSummary: string, items: ExchangeRequest['items']) => api<SalesReturn>('/api/me/returns', { method: 'POST', body: JSON.stringify({ orderId, reasonSummary, items }) }),
  cancel: (id: string, reason: string) => api<SalesReturn>(`/api/me/returns/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
}
