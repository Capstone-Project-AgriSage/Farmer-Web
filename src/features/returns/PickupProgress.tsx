import type { ReturnPickupAttempt } from '../../api/returnsApi'

const time = (iso: string | null) => iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : ''

/** One earlier attempt, in a short line. */
function line(p: ReturnPickupAttempt): string {
  switch (p.status) {
    case 'PICKED_UP': return `${p.assignedTo.fullName}: đã lấy hàng${p.pickedUpAt ? ` lúc ${time(p.pickedUpAt)}` : ''}`
    case 'FAILED': return `${p.assignedTo.fullName}: không lấy được${p.failedAt ? ` lúc ${time(p.failedAt)}` : ''}${p.failureReason ? ` (${p.failureReason})` : ''}`
    case 'CANCELLED': return `${p.assignedTo.fullName}: đã hủy${p.cancelReason ? ` (${p.cancelReason})` : ''}`
    default: return `${p.assignedTo.fullName}: đã phân công${p.scheduledAt ? `, hẹn ${time(p.scheduledAt)}` : ''}`
  }
}

/**
 * Where the store's trips to collect the goods stand (FLOW_4 §6 pickup attempts): the appointment, the collection, or
 * why the last trip failed, then the earlier trips.
 */
export default function PickupProgress({ status, pickups }: { status: string; pickups: ReturnPickupAttempt[] }) {
  if (!pickups.length) return null
  const [latest, ...earlier] = pickups
  const waiting = status === 'REQUESTED' || status === 'APPROVED'
  let current: string | null = null
  if (latest.status === 'ASSIGNED') current = latest.scheduledAt ? `Hẹn đến lấy hàng lúc ${time(latest.scheduledAt)}.` : 'Nhân viên sẽ gọi cho bạn trước khi đến.'
  else if (latest.status === 'PICKED_UP') current = `Nhân viên ${latest.assignedTo.fullName} đã lấy hàng${latest.pickedUpAt ? ` lúc ${time(latest.pickedUpAt)}` : ''}${status === 'APPROVED' ? ' và đang mang về cửa hàng.' : '.'}`
  else if (latest.status === 'FAILED' && waiting) current = `Lần lấy hàng chưa thành công${latest.failureReason ? `: ${latest.failureReason}` : ''}. Cửa hàng sẽ hẹn lại với bạn.`
  else if (latest.status === 'CANCELLED' && waiting) current = 'Cửa hàng đang sắp xếp lại người đến lấy hàng.'
  // The latest trip is already told above; without that sentence it belongs to the list.
  const history = current ? earlier : pickups
  return <div className="space-y-2" aria-label="Tiến trình lấy hàng">
    {current && <p data-testid="pickup-current">{current}</p>}
    {history.length > 0 && <div className="text-sm text-text-secondary"><p className="font-medium">Các lần đi lấy hàng</p><ul className="list-disc pl-5">{history.map(p => <li key={p.id}>{line(p)}</li>)}</ul></div>}
  </div>
}
