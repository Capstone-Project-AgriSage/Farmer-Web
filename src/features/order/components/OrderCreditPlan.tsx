import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { debtApi } from '../../../api/debtApi'
import type { DebtEntryListItem, OrderCreditPlan as Plan } from '../../../api/types'
import { usePermissions } from '../../../context/PermissionContext'
import PaymentSchedule, { type ScheduleRow } from '../../debt/PaymentSchedule'
import { planLabel } from '../../debt/creditPlanLabels'
import { formatVnd } from '../../../data/format'

const stateOf = (entry: DebtEntryListItem) => {
  if (entry.status === 'CANCELLED') return 'Đã hủy'
  if (entry.status === 'PAID') return entry.totalPaid > 0 ? 'Đã trả xong' : 'Không phải trả nữa'
  if (entry.isOverdue) return `Đã qua hạn ${entry.overdueDays} ngày`
  return entry.totalPaid > 0 ? 'Đã trả một phần' : undefined
}

// Returned goods and reductions are not payments: the row says so and no longer asks for that money.
const noteOf = (entry: DebtEntryListItem) => {
  const reduced = entry.reducedAmount ?? 0
  return [reduced > 0 ? `Đã trừ ${formatVnd(reduced)} (trả hàng, giảm nợ)` : '', stateOf(entry)].filter(Boolean).join(', ') || undefined
}

const toRow = (entry: DebtEntryListItem): ScheduleRow => {
  const info = entry.interest
  // What the payment has cost so far plus what its due date will still add.
  const interest = (info?.interestAmount ?? 0) + (info?.overdueInterestAmount ?? 0) + (info?.upcomingInterest ?? 0)
  // What was taken off comes off the goods first; a write-off may also forgive interest.
  const reduced = entry.reducedAmount ?? 0
  const principal = Math.max(0, entry.originalAmount - reduced)
  const interestLeft = Math.max(0, interest - Math.max(0, reduced - entry.originalAmount))
  return {
    number: info?.installmentNumber ?? 1,
    dueDate: entry.dueDate,
    principal,
    interest: interestLeft,
    total: principal + interestLeft,
    note: noteOf(entry),
  }
}

/** How a credit order is paid: the expected dates until the goods arrive, then the debts that were really booked. */
export default function OrderCreditPlan({ orderId, plan, cancelled }: { orderId: string; plan: Plan; cancelled: boolean }) {
  const { hasPermission } = usePermissions()
  const canReadDebt = hasPermission('MY_DEBT.READ')
  const received = plan.payments.length === 0
  const [debts, setDebts] = useState<DebtEntryListItem[]>([])

  // `plan` is a new object each time the order reloads, so the debts follow it.
  useEffect(() => {
    if (!received || !canReadDebt) return
    let stale = false
    debtApi
      .getEntries({ orderId, pageSize: 100 })
      .then((page) => !stale && setDebts(page.items))
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [orderId, received, canReadDebt, plan])

  // The goods received may have been too little for the chosen number of payments: name what was really booked.
  const booked = received ? debts[0]?.interest : null
  const label = booked?.planType ? planLabel(booked.planType, booked.installmentCount) : planLabel(plan.plan, plan.installments)
  const rows = received ? debts.map(toRow).sort((a, b) => a.number - b.number) : plan.payments
  return (
    <div className="space-y-3 text-[15px] text-text-secondary">
      <p>
        Mua chịu, <strong className="font-medium text-text-primary">{label.toLowerCase()}</strong>
      </p>
      {rows.length > 0 && !cancelled && <PaymentSchedule rows={rows} caption={received ? 'Lịch trả của đơn' : 'Lịch trả dự kiến'} />}
      {!received && !cancelled && (
        <p className="leading-relaxed">Lịch dự kiến, tính như bác nhận hàng hôm nay. Nợ chỉ ghi vào Sổ nợ khi bác nhận hàng, theo số lượng thực nhận.</p>
      )}
      {received && rows.length > 0 && (
        <Link to="/debt" className="inline-flex min-h-[44px] items-center text-text-primary underline underline-offset-4">
          Xem và trả trong Sổ nợ
        </Link>
      )}
    </div>
  )
}
