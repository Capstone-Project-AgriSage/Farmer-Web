import { api } from './client'
import type { PickupAddress, ReturnCollection } from './returnsApi'
export type ExchangeStatus = 'REQUESTED' | 'APPROVED' | 'RECEIVED' | 'READY_TO_COMPLETE' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'
export const exchangeStatus: Record<ExchangeStatus, string> = { REQUESTED: 'Chờ duyệt', APPROVED: 'Đã duyệt', RECEIVED: 'Đang kiểm tra', READY_TO_COMPLETE: 'Chờ quyết toán', COMPLETED: 'Hoàn thành', REJECTED: 'Bị từ chối', CANCELLED: 'Đã hủy' }
// Exchange at home (EXCHANGES.md, 2026-12-02): the store collects the old goods at the Farmer's address and delivers the
// new ones there. Dearer → the Farmer pays the difference on the replacement order (payOS); cheaper → cash brought by the
// driver or a bank transfer to the account the Farmer typed.
export type ExchangeMethod = 'IN_STORE' | 'AT_HOME'
export type ExchangeRefundMethod = 'CASH_ON_DELIVERY' | 'BANK_TRANSFER'
export const exchangeMethod: Record<ExchangeMethod, string> = { IN_STORE: 'Đổi tại cửa hàng', AT_HOME: 'Đổi tại nhà' }
export const exchangeRefundMethod: Record<ExchangeRefundMethod, string> = { CASH_ON_DELIVERY: 'Tiền mặt, nhân viên giao hàng mang đến', BANK_TRANSFER: 'Chuyển khoản' }
export interface ExchangeRefundBank { bankName: string; accountNumber: string; accountHolder: string }
/** The replacement order once settled; an at-home one waits for the difference (`remainingToPay` > 0) and the delivery. */
export interface ExchangeReplacementOrder { orderId: string; orderNumber: string; orderStatus: string; fulfillmentType: string; remainingToPay: number }
export interface ReturnSource { deliveryItemLotAllocationId: string | null; originalStockMovementItemId: string | null; inventoryLotId: string; lotNumber: string | null; returnableBaseQuantity: number; returnDeadline?: string | null }
/** Store policy (FLOW_4 §6): `returnDeadline` = last day (yyyy-MM-dd) to ask, `returnBlockedReason` when the 7 days are over. */
/** Returns and exchanges lock each other; after a completed exchange `replacementOrder*` name the order that carries on. */
export interface Exchangeable { exchangeBlockedReason?: string | null; returnBlockedReason?: string | null; returnWindowDays?: number; replacementOrderId?: string | null; replacementOrderNumber?: string | null; orderNumber: string; items: { orderItemId: string; storeProductId?: string | null; productName: string; returnableBaseQuantity: number; alreadyReturnedBaseQuantity: number; fulfilledBaseQuantity: number; unitPrice: number; conversionToBase: number; returnDeadline?: string | null; sources: ReturnSource[] }[] }
export interface ExchangeReturnLine { id: string; orderItemId: string; returnedBaseQuantity: number; returnValue: number; conditionStatus: string; inspectionNote: string | null; inventoryDisposition: string }
export interface ExchangeListItem { counterOutstanding?: number | null; id: string; orderId: string; orderNumber: string; returnNumber: string; customerName: string; status: ExchangeStatus; replacementAmount: number; difference: number | null; createdAt: string }
export interface ReplacementLine { id: string; storeProductId: string; productPackagingId: string; productName: string; packagingName: string; quantity: number; baseQuantity: number; unitPrice: number; lineTotal: number }
export interface Exchange {
 settlement?: { oneTrip: boolean; originalSettlement: string | null; transferDue: number; cashAtDoor: number } | null
 counterOutstanding?: number | null; deferredCounterSettlement?: boolean; id: string; orderId: string; orderNumber: string; status: ExchangeStatus; reason: string; replacementAmount: number; difference: number | null; replacementOrderId: string | null; replacementOrderNumber: string | null; settlementReference: string | null; createdAt: string; completedAt: string | null; replacements: ReplacementLine[]; originalItems: { orderItemId: string; productName: string; packagingName: string }[]; history: { action: string; occurredAt: string; reason: string | null }[]; return: { evidenceImageUrl?: string | null; id: string; returnNumber: string; customerName: string; totalReturnAmount: number; totalDebtAdjustment: number; totalRefundAmount: number; items: ExchangeReturnLine[]; refunds: { id: string; refundNumber: string; amount: number; refundMethod: string; status: string }[]; collection?: ReturnCollection | null }
 /** Older API answers have none of these: an in-store exchange. */
 method?: ExchangeMethod; refundMethod?: ExchangeRefundMethod | null; refundBank?: ExchangeRefundBank | null; replacement?: ExchangeReplacementOrder | null }
export interface ExchangeRequest { orderId: string; requestKey: string; reason: string; evidenceImageUrl: string; items: { orderItemId: string; returnedBaseQuantity: number; reasonCode: string; deliveryItemLotAllocationId?: string | null; originalStockMovementItemId?: string | null }[]; replacements: { storeProductId: string; productPackagingId: string; quantity: number }[]
 method?: ExchangeMethod; pickupAddressId?: string; pickupAddress?: PickupAddress; refundMethod?: ExchangeRefundMethod; refundBank?: ExchangeRefundBank }
export interface ExchangePage { items: ExchangeListItem[]; totalCount: number; totalPages: number; page: number; pageSize: number }
/** The status in words; a settled at-home exchange tells whether it waits for the difference or for the delivery. */
export function exchangeProgress(e: Exchange): string {
 const order = e.replacement
 if (e.settlement?.oneTrip) {
  if (e.status === 'APPROVED' && order) {
   if (e.settlement.originalSettlement !== 'CREDIT' && order.remainingToPay > 0) return 'Chờ thanh toán chênh lệch'
   return 'Chờ giao hàng mới và nhận lại hàng cũ'
  }
  return exchangeStatus[e.status]
 }
 if (e.status === 'COMPLETED' && e.method === 'AT_HOME' && order) {
  if (order.remainingToPay > 0) return 'Chờ thanh toán chênh lệch'
  if (order.orderStatus !== 'COMPLETED') return 'Đang giao hàng mới'
 }
 return exchangeStatus[e.status]
}
/** Only the last 4 digits of an account number. */
export const maskedAccount = (n: string) => n.length <= 4 ? n : `•••• ${n.slice(-4)}`
const base = '/api/me/exchanges'
const post = <T,>(url: string, data?: unknown) => api<T>(url, { method: 'POST', ...(data === undefined ? {} : { body: JSON.stringify(data) }) })
export const exchangesApi = {
 list: (params: { page?: number; orderId?: string; status?: string; search?: string } = {}) => api<ExchangePage>(`${base}?${new URLSearchParams(Object.entries(params).filter(([,v]) => v !== undefined && v !== '').map(([k,v]) => [k, String(v)]))}`),
 get: (id: string) => api<Exchange>(`${base}/${id}`),
 exchangeable: (id: string) => api<Exchangeable>(`/api/me/orders/${id}/exchangeable`),
 checkReplacements: (orderId: string, replacements: ExchangeRequest['replacements']) => post<void>(`${base}/check-replacements`, { orderId, replacements }),
 create: (data: ExchangeRequest) => post<Exchange>(base, data),
 action: (id: string, action: string, reason?: string) => post<Exchange>(`${base}/${id}/${action}`, reason ? { reason } : undefined),
 inspect: (id: string, itemId: string, conditionStatus: string, inspectionNote: string) => api<Exchange>(`${base}/${id}/items/${itemId}/inspection`, { method: 'PUT', body: JSON.stringify({ conditionStatus, inspectionNote }) }),
 complete: (id: string, data: { confirmedDifference: number; settlementReference: string; lots: { replacementItemId: string; inventoryLotId: string; baseQuantity: number }[] }) => post<Exchange>(`${base}/${id}/complete`, data),
}
