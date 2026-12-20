import { api } from './client'
import type { Exchangeable, ExchangeRequest } from './exchangesApi'
import type { DeliveryAddressResponse, PagedResult } from './types'

export const returnReasons = { WRONG_PRODUCT: 'Giao sai sản phẩm', DAMAGED_PRODUCT: 'Sản phẩm bị hư hỏng', QUALITY_ISSUE: 'Chất lượng không đạt', EXPIRED_PRODUCT: 'Hết hạn sử dụng', DELIVERY_DAMAGE: 'Hư hỏng khi vận chuyển', CUSTOMER_REJECTION: 'Không còn nhu cầu', OTHER: 'Lý do khác' } as const
export type ReturnReason = keyof typeof returnReasons
export type PickupAddress = { recipientName: string; recipientPhone: string; addressLine: string; province: string; ward?: string | null; district?: string | null; latitude?: number | null; longitude?: number | null }
/** One time the store sent a staff member to collect the goods (FLOW_4 §6 pickup attempts), newest first. */
export interface ReturnPickupAttempt { id: string; status: 'ASSIGNED' | 'PICKED_UP' | 'FAILED' | 'CANCELLED'; assignedTo: { storeMemberId: string; fullName: string; phoneNumber: string | null }; scheduledAt: string | null; note: string | null; pickedUpAt: string | null; failedAt: string | null; failureReason: string | null; cancelledAt: string | null; cancelReason: string | null; createdAt: string }
/** Older API answers have no `pickups`. */
export interface ReturnCollection { method: 'STORE_DROP_OFF' | 'STAFF_PICKUP'; address: DeliveryAddressResponse | null; assignedTo: { storeMemberId: string; fullName: string; phoneNumber: string | null } | null; assignedAt: string | null; pickups?: ReturnPickupAttempt[] }
export interface CreateReturn { operationKey?: string; orderId: string; reasonSummary: string; evidenceImageUrl: string; items: ExchangeRequest['items']; collectionMethod: ReturnCollection['method']; pickupAddressId?: string; pickupAddress?: PickupAddress }

export const returnStatus: Record<string, string> = { REQUESTED: 'Chờ duyệt', APPROVED: 'Đã duyệt', RECEIVED: 'Đã nhận hàng', INSPECTED: 'Đã kiểm tra', PARTIALLY_RESOLVED: 'Đang hoàn tiền', REFUND_PENDING: 'Chờ hoàn tiền', COMPLETED: 'Hoàn thành', REJECTED: 'Bị từ chối', CANCELLED: 'Đã hủy' }
export interface ReturnSummary { id: string; orderId: string; returnNumber: string; status: string; requestedAt: string; totalReturnAmount: number; totalRefundAmount: number }
export interface SalesReturn extends ReturnSummary {
  evidenceImageUrl?: string | null
  reasonSummary: string | null; totalDebtAdjustment: number
  collection?: ReturnCollection | null
  items: { id: string; orderItemId: string; inventoryLotId: string; returnedBaseQuantity: number; reasonCode: string; conditionStatus: string; inventoryDisposition?: string; inspectionNote: string | null }[]
  refunds: { id: string; amount: number; status: string }[]
}
export const returnsApi = {
  uploadEvidence: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return api<{ url: string }>('/api/files/return-evidence', { method: 'POST', body })
  },
  returnable: (id: string) => api<Exchangeable>(`/api/me/orders/${id}/returnable`),
  list: async (orderId: string, page: number) => {
    const result = await api<PagedResult<ReturnSummary>>(`/api/me/returns?${new URLSearchParams({ orderId, page: String(page), pageSize: '10' })}`)
    // Fail closed against an older deployment that ignores orderId; never display another order's returns.
    if (result.items.some(item => item.orderId !== orderId)) throw new Error('Không tải được trả hàng theo đơn. Backend cần cập nhật bộ lọc orderId.')
    return result
  },
  get: (id: string) => api<SalesReturn>(`/api/me/returns/${id}`),
  create: (data: CreateReturn) => api<SalesReturn>('/api/me/returns', { method: 'POST', body: JSON.stringify(data) }),
  cancel: (id: string, reason: string) => api<SalesReturn>(`/api/me/returns/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
}
