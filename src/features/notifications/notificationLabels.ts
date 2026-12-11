import type { NotificationItem } from '../../api/notificationsApi'

export const notificationFilters = [
  { value: '', label: 'Tất cả' },
  { value: 'UNREAD', label: 'Chưa đọc' },
  { value: 'READ', label: 'Đã đọc' },
  { value: 'ARCHIVED', label: 'Đã lưu trữ' },
] as const

export function notificationIcon(type: string) {
  switch (type) {
    case 'ORDER_STATUS_CHANGED': return 'task_alt'
    case 'PAYMENT_CONFIRMED': case 'DEBT_PAYMENT_CONFIRMED': case 'EXCHANGE_PAYMENT_REQUIRED': return 'payments'
    case 'PAYMENT_FAILED': case 'DELIVERY_FAILED': return 'error_outline'
    case 'RETURN_REQUESTED': case 'RETURN_RESULT': return 'assignment_return'
    case 'REFUND_REQUESTED': case 'REFUND_RESULT': return 'currency_exchange'
    case 'AI_DIAGNOSIS_COMPLETED': case 'DIAGNOSIS_REVIEWED': case 'DIAGNOSIS_RECOMMENDATIONS': return 'psychology'
    case 'DELIVERY_ASSIGNED': case 'DELIVERY_COMPLETED': case 'DELIVERY_REQUIRED': case 'DELIVERY_PARTIAL': return 'local_shipping'
    case 'DEBT_CREATED': case 'DEBT_DISPUTED': case 'DEBT_OVERDUE': case 'DEBT_DUE_SOON': case 'CREDIT_LIMIT_CHANGED': return 'account_balance_wallet'
    case 'DEBT_DUE_DATE_CHANGED': return 'sync'
    case 'DEBT_REDUCED': case 'DEBT_CANCELLED': return 'check_circle'
    case 'DEBT_DISPUTE_RESOLVED': return 'task_alt'
    case 'OUT_OF_STOCK': case 'STOCK_RECEIVED': case 'STOCK_ISSUED': case 'STOCK_ADJUSTED': case 'LOW_STOCK': return 'inventory_2'
    case 'EXPIRY_WARNING': return 'event_busy'
    default: return 'notifications'
  }
}
export type NotificationTone = 'success' | 'danger' | 'warning' | 'info'

/** How a notification should read at a glance: done, went wrong, needs attention soon, or just news. */
export function notificationTone(type: string): NotificationTone {
  switch (type) {
    case 'PAYMENT_CONFIRMED': case 'DEBT_PAYMENT_CONFIRMED': case 'DELIVERY_COMPLETED':
    case 'DEBT_REDUCED': case 'DEBT_CANCELLED': case 'DEBT_DISPUTE_RESOLVED': case 'AI_DIAGNOSIS_COMPLETED': return 'success'
    case 'PAYMENT_FAILED': case 'DELIVERY_FAILED': case 'DEBT_OVERDUE': case 'OUT_OF_STOCK': return 'danger'
    case 'DEBT_CREATED': case 'DEBT_DUE_SOON': case 'DEBT_DISPUTED': case 'DELIVERY_PARTIAL':
    case 'EXCHANGE_PAYMENT_REQUIRED': case 'EXPIRY_WARNING': case 'LOW_STOCK': return 'warning'
    default: return 'info'
  }
}

export function notificationTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date)
}
export function notificationTarget(item: NotificationItem): string | null {
  const data = item.data
  if (!data || typeof data.entityId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.entityId)) return null
  const orderId = typeof data.orderId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.orderId) ? data.orderId : null
  switch (data.entityType) {
    case 'ORDER': return '/orders/' + data.entityId
    case 'PAYMENT': return orderId ? '/orders/' + orderId : data.orderId === null ? '/debt' : '/orders'
    case 'DELIVERY': case 'SALES_RETURN': case 'REFUND': return orderId ? '/orders/' + orderId : '/orders'
    case 'DIAGNOSIS_CASE': return '/ai-doctor/cases/' + data.entityId
    // DEBT_ACCOUNT: milestone reminders (due soon, due today, overdue) group every debt with the same due date.
    case 'DEBT_ENTRY': case 'DEBT_ACCOUNT': case 'CREDIT_PROFILE': return '/debt'
    default: return null
  }
}
