import { formatCurrency as money } from '../../data/format'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { exchangesApi, exchangeMethod, exchangeProgress, exchangeRefundMethod, exchangeStatus, maskedAccount, type Exchange, type ExchangePage, type Exchangeable } from '../../api/exchangesApi'
import { ApiError, describeApiError } from '../../api/client'
import type { DeliveryAddressResponse } from '../../api/types'
import { usePermissions } from '../../context/PermissionContext'
import { startPayosPayment } from '../checkout/payos'
import PickupProgress from '../returns/PickupProgress'
import ExchangeRequestForm from './ExchangeRequestForm'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import { maxUnits } from '../returns/returnUnits'
const addressText = (a: DeliveryAddressResponse) => [a.addressLine, a.ward, a.district, a.province].filter(Boolean).join(', ')

const conditions: Record<string, string> = { PENDING_INSPECTION: 'Chưa kiểm tra', RESELLABLE: 'Còn bán được', STORE_FAULT: 'Lỗi cửa hàng — được nhận đổi', DAMAGED: 'Hư hỏng', EXPIRED: 'Hết hạn', UNUSABLE: 'Không sử dụng được' }
const history: Record<string,string> = { EXCHANGE_REQUESTED: 'Đã gửi yêu cầu', EXCHANGE_APPROVE: 'Cửa hàng đã duyệt', EXCHANGE_REJECT: 'Cửa hàng từ chối', EXCHANGE_CANCEL: 'Đã hủy', EXCHANGE_RECEIVE: 'Đã nhận hàng thu hồi', EXCHANGE_INSPECT: 'Đã kiểm tra tình trạng', EXCHANGE_COMPLETE_INSPECTION: 'Đã chốt kiểm tra và chênh lệch', EXCHANGE_COMPLETE: 'Đã hoàn tất đổi hàng', EXCHANGE_ASSIGN_PICKUP: 'Cửa hàng hẹn người đến lấy hàng', EXCHANGE_CANCEL_PICKUP: 'Cửa hàng hủy lượt đến lấy hàng', EXCHANGE_CHANGE_METHOD: 'Cửa hàng đổi cách đổi hàng' }
export default function OrderExchangePanel({ creditOrder = false, orderId, completed, onChanged, refreshKey = 0, deliveryAddress = null, orderItems = [] }: { creditOrder?: boolean; orderId: string; completed: boolean; onChanged?: () => void; refreshKey?: number; deliveryAddress?: DeliveryAddressResponse | null; orderItems?: { id: string; storeProductId?: string | null; packagingName?: string | null }[] }) {
 const { hasPermission } = usePermissions()
 const [page, setPage] = useState(1); const [list, setList] = useState<ExchangePage | null>(null)
 const [selected, setSelected] = useState<Exchange | null>(null); const [creating, setCreating] = useState(false)
 const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [cancelReason, setCancelReason] = useState(''); const [confirmCancel, setConfirmCancel] = useState(false)
 const [checked, setChecked] = useState<{ orderId: string; value: Exchangeable } | null>(null)
 const eligibility = checked?.orderId === orderId ? checked.value : null
 const [paying, setPaying] = useState(false), [payError, setPayError] = useState('')
 const read = hasPermission('MY_EXCHANGES.READ')
 useEffect(() => {
  if (!completed || !hasPermission('MY_EXCHANGES.CREATE')) return
  let active = true
  exchangesApi.exchangeable(orderId).then(value => { if (active) setChecked({ orderId, value }) }).catch(e => { if (active) setError(e.message) })
  return () => { active = false }
 }, [orderId, completed, hasPermission, list, refreshKey])
 const blocked = eligibility?.exchangeBlockedReason || (eligibility && !eligibility.items.some(i => maxUnits(i) > 0) ? 'Đơn hàng không còn số lượng đủ điều kiện đổi.' : '')
 const load = useCallback(async () => { if (!read) return; try { setList(await exchangesApi.list({ orderId, page })); setError('') } catch(e) { setError(e instanceof Error ? e.message : 'Không tải được yêu cầu đổi') } }, [orderId, page, read])
 useEffect(() => {
  if (!read) return
  let active = true
  exchangesApi.list({ orderId, page }).then(value => { if (active) { setList(value); setError('') } }).catch(error => { if (active) setError(error instanceof Error ? error.message : 'Không tải được yêu cầu đổi') })
  return () => { active = false }
 }, [orderId, page, read])
 const open = async (id: string) => { setBusy(true); setError(''); try { setSelected(await exchangesApi.get(id)); await load() } catch(e) { setError(e instanceof Error ? e.message : 'Không tải được yêu cầu') } finally { setBusy(false) } }
 // Runs from the confirm dialog; a failure is thrown so the dialog shows it and stays open.
 const cancel = async () => {
  if (!selected) return
  const updated = await exchangesApi.action(selected.id, 'cancel', cancelReason.trim())
  setConfirmCancel(false); setSelected(updated); setCancelReason(''); await load(); onChanged?.()
 }
 // Exchange at home, dearer goods: the difference is paid on the replacement order, like an online order.
 const payDifference = async (replacementOrderId: string) => {
  setPaying(true); setPayError('')
  try { await startPayosPayment(replacementOrderId) } // the browser is leaving for payOS; keep the button locked
  catch (e) { setPaying(false); setPayError(e instanceof ApiError && e.status === 503 ? 'Thanh toán online đang gián đoạn. Bác vui lòng thử lại sau hoặc thanh toán tại cửa hàng.' : describeApiError(e, 'Không tạo được link thanh toán.')) }
 }
 if (!read && !hasPermission('MY_EXCHANGES.CREATE')) return null
 const oneTrip = selected?.settlement?.oneTrip
 const onCredit = oneTrip && selected.settlement?.originalSettlement === 'CREDIT'
 const refunds = selected?.return.refunds.filter(r => r.refundMethod !== 'EXCHANGE_CREDIT') ?? []
 return <section className="border border-brand-dark/15 rounded-2xl bg-white p-5 md:p-7 space-y-5 mt-8">
  <div className="flex flex-wrap justify-between items-center gap-3"><h2 className="text-xl font-semibold">Đổi hàng</h2>{completed && hasPermission('MY_EXCHANGES.CREATE') && !blocked && <button type="button" disabled={!eligibility || Boolean(blocked) || busy} className="focus-ring border border-brand-dark/30 rounded-full px-4 py-2 disabled:opacity-50 transition-colors enabled:hover:border-brand-green enabled:hover:bg-brand-green enabled:hover:text-white" onClick={() => { setCreating(!creating); setSelected(null) }}>{creating ? 'Đóng biểu mẫu' : 'Yêu cầu đổi hàng'}</button>}</div>
  <p className="text-sm text-text-secondary">Khi đổi tại nhà, cửa hàng kiểm tra hàng cũ qua video trước khi giao hàng mới và nhận lại hàng cũ. Hàng đã trả hoặc đang đổi được trừ khỏi số lượng còn đủ điều kiện.</p>
  {blocked && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{blocked}{eligibility?.replacementOrderId && <> <Link className="underline" to={`/orders/${eligibility.replacementOrderId}`}>Mở đơn thay thế {eligibility.replacementOrderNumber}</Link></>}</p>}
  {error && <p role="alert" className="text-red-800 bg-red-50 p-3 rounded-lg">{error}</p>}
  {creating && eligibility && !blocked && <ExchangeRequestForm creditOrder={creditOrder} orderId={orderId} deliveryAddress={deliveryAddress} orderItems={orderItems} onCreated={e => { setCreating(false); setChecked(null); setSelected(e); setPage(1); void load(); onChanged?.() }} />}
  {read && <><div className="space-y-3">{list?.items.map(e => <button type="button" key={e.id} disabled={busy} className="w-full text-left border rounded-xl p-4 flex flex-wrap justify-between gap-2 hover:bg-emerald-50" onClick={() => open(e.id)}><span>{e.returnNumber} · {new Date(e.createdAt).toLocaleDateString('vi-VN')}</span><span>{exchangeStatus[e.status]}</span>
   {e.counterOutstanding != null && <span>{e.counterOutstanding === 0
    ? e.difference === 0 ? 'Đổi ngang giá' : 'Đã thanh toán đủ'
    : `${(e.difference ?? 0) > 0 ? 'Còn phải trả' : 'Chờ hoàn'} ${money(e.counterOutstanding)}`}</span>}</button>)}{list?.items.length === 0 && <p className="text-sm text-text-secondary">Chưa có yêu cầu đổi hàng cho đơn này.</p>}</div>
  {list && list.totalPages > 1 && <nav aria-label="Phân trang đổi hàng" className="flex gap-3 items-center"><button type="button" disabled={page <= 1 || busy} onClick={() => setPage(page - 1)}>Trang trước</button><span>{page} / {list.totalPages}</span><button type="button" disabled={page >= list.totalPages || busy} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}</>}
  {selected && <div className="border-t pt-5 space-y-4"><div className="flex justify-between gap-3"><h3 className="font-semibold">{selected.return.returnNumber} · {exchangeProgress(selected)}</h3><button type="button" disabled={busy} onClick={() => open(selected.id)}>Làm mới</button></div>
   {selected.method === 'AT_HOME' && <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800">{exchangeMethod.AT_HOME}</span>}
   <p>Lý do: {selected.reason}</p>
   {selected.return.evidenceImageUrl && <a href={selected.return.evidenceImageUrl} target="_blank" rel="noreferrer" aria-label="Mở ảnh tình trạng hàng đổi"><img src={selected.return.evidenceImageUrl} alt="Ảnh tình trạng hàng đổi" className="h-40 w-40 rounded-xl border object-cover" /></a>}
   {selected.counterOutstanding != null && (
    <p role="status" className="rounded-xl bg-slate-50 p-4 font-semibold">
     {selected.counterOutstanding === 0
      ? selected.difference === 0 ? 'Đổi ngang giá, không cần thanh toán' : 'Đã thanh toán đủ chênh lệch'
      : (selected.difference ?? 0) > 0
       ? `Còn phải trả tại cửa hàng ${money(selected.counterOutstanding)}`
       : `Chờ cửa hàng hoàn ${money(selected.counterOutstanding)}`}
    </p>
   )}
   {!onCredit && (!oneTrip || selected.status === 'APPROVED') && !selected.deferredCounterSettlement && selected.replacement && selected.replacement.remainingToPay > 0 && <div className="space-y-2 rounded-xl bg-amber-50 p-4 text-amber-950" aria-label="Thanh toán chênh lệch">
    <p className="font-semibold">Cần thanh toán chênh lệch: {money(selected.replacement.remainingToPay)}</p>
    <p className="text-sm">Thanh toán qua payOS. Sau khi nhận tiền, cửa hàng xác nhận và giao hàng mới tới Bác.</p>
    {hasPermission('MY_PAYMENTS.CREATE') && <button type="button" disabled={paying} className="rounded-full bg-brand-dark px-5 py-2 text-white disabled:opacity-50" onClick={() => void payDifference(selected.replacement!.orderId)}>{paying ? 'Đang mở payOS…' : 'Thanh toán chênh lệch'}</button>}
    {payError && <p role="alert" className="text-sm text-red-800">{payError}</p>}
   </div>}
   {oneTrip && selected.method === 'AT_HOME' && selected.status === 'APPROVED' && (
    <p>Nhân viên giao hàng mới và nhận lại hàng cũ trong cùng một chuyến sau khi cửa hàng kiểm tra qua video.</p>
   )}
   {!oneTrip && selected.method === 'AT_HOME' && selected.return.collection && <div className="space-y-2 rounded-xl border p-4"><h4 className="font-semibold">Cửa hàng đến lấy hàng đổi</h4>
    {selected.return.collection.address && <><p>{selected.return.collection.address.recipientName} · {selected.return.collection.address.recipientPhone}</p><p>{addressText(selected.return.collection.address)}</p></>}
    {selected.return.collection.assignedTo ? <p>Nhân viên đến lấy: <strong>{selected.return.collection.assignedTo.fullName}</strong>{selected.return.collection.assignedTo.phoneNumber && <> · <a className="underline" href={`tel:${selected.return.collection.assignedTo.phoneNumber}`}>{selected.return.collection.assignedTo.phoneNumber}</a></>}</p> : (selected.status === 'REQUESTED' || selected.status === 'APPROVED') && <p className="text-sm text-text-secondary">Chờ cửa hàng phân công người đến lấy.</p>}
    <PickupProgress status={selected.status} pickups={selected.return.collection.pickups ?? []} />
   </div>}
   <div className="grid sm:grid-cols-2 gap-3"><p>Giá trị hàng thu hồi: {money(selected.return.totalReturnAmount)}</p><p>Giảm công nợ: {money(selected.return.totalDebtAdjustment)}</p><p>Hàng thay thế: {money(selected.replacementAmount)}</p><p className="font-semibold">{selected.counterOutstanding != null ? `Chênh lệch ban đầu ${money(Math.abs(selected.difference ?? 0))}` : selected.difference === null ? 'Tiền chênh lệch chờ kiểm tra' : selected.difference === 0 ? 'Đổi ngang giá'
    : selected.status === 'REJECTED' || selected.status === 'CANCELLED' ? 'Không phát sinh thanh toán'
    : onCredit ? `${selected.difference > 0
      ? selected.status === 'COMPLETED' ? 'Đã cộng vào công nợ' : 'Dự kiến cộng vào công nợ khi đổi xong'
      : 'Chênh lệch giảm nợ hoặc hoàn phần dư'}: ${money(Math.abs(selected.difference))}`
    : oneTrip && selected.difference > 0 && selected.replacement?.remainingToPay === 0 && ['APPROVED', 'COMPLETED'].includes(selected.status)
      ? `Đã thanh toán chênh lệch: ${money(selected.difference)}` : `${selected.difference > 0 ? 'Bác thanh toán thêm' : 'Cửa hàng hoàn lại'}: ${money(Math.abs(selected.difference))}`}</p></div>
   <div><h4 className="font-semibold">Hàng thu hồi</h4>{selected.return.items.map((i,n) => <p key={i.id}>{selected.originalItems.find(o => o.orderItemId === i.orderItemId)?.productName ?? `Dòng ${n + 1}`}: {i.returnedBaseQuantity} đơn vị cơ sở · {conditions[i.conditionStatus] ?? i.conditionStatus}{i.conditionStatus !== 'PENDING_INSPECTION' && i.inventoryDisposition === 'NONE' && ' · Không được nhận đổi, không giảm nợ/hoàn tiền'}{i.inspectionNote && ` · ${i.inspectionNote}`}</p>)}</div>
   <div><h4 className="font-semibold">Sản phẩm thay thế</h4>{selected.replacements.map(i => <p key={i.id}>{i.productName} · {i.packagingName} × {i.quantity} — {money(i.lineTotal)}</p>)}</div>
   {selected.method === 'AT_HOME' && (!oneTrip || refunds.length > 0 || (!onCredit && (selected.difference ?? 0) < 0)) && <div className="space-y-1 text-sm"><h4 className="font-semibold">Nhận tiền hoàn chênh lệch</h4>
    <p>{exchangeRefundMethod[selected.refundMethod ?? 'CASH_ON_DELIVERY']}</p>
    {selected.refundBank && <p className="text-text-secondary">{selected.refundBank.bankName} · {maskedAccount(selected.refundBank.accountNumber)} · {selected.refundBank.accountHolder}</p>}
    {refunds.filter(r => r.refundMethod === 'CASH' && r.status === 'PENDING').map(r => <p key={r.id}>Nhân viên giao hàng sẽ đưa Bác {money(r.amount)} khi giao hàng mới; Bác ký nhận trên máy của nhân viên.</p>)}
    {refunds.filter(r => r.status === 'COMPLETED').map(r => <p key={r.id}>Đã hoàn {money(r.amount)} · {r.refundNumber}</p>)}
    {!refunds.length && <p className="text-xs text-text-secondary">Chỉ dùng khi hàng mới rẻ hơn hàng đổi lại.</p>}
   </div>}
   {selected.replacementOrderId && <Link to={`/orders/${selected.replacementOrderId}`} className="underline">Xem đơn thay thế {selected.replacementOrderNumber}</Link>}
   <ol className="space-y-2 text-sm">{selected.history.map((h,n) => <li key={n}>{new Date(h.occurredAt).toLocaleString('vi-VN')} · {history[h.action] ?? 'Cập nhật yêu cầu'}{h.reason && ` · ${h.reason}`}</li>)}</ol>
   {selected.status === 'REQUESTED' && hasPermission('MY_EXCHANGES.CANCEL') && <div className="space-y-2"><label className="block">Lý do hủy<input className="border rounded-lg px-3 py-2 w-full" maxLength={1000} value={cancelReason} onChange={e => setCancelReason(e.target.value)} disabled={busy} /></label><button type="button" className="text-red-800 border rounded-full px-4 py-2 disabled:opacity-50" disabled={busy || !cancelReason.trim()} onClick={() => setConfirmCancel(true)}>Hủy yêu cầu đổi</button></div>}
   {confirmCancel && selected.status === 'REQUESTED' && <ConfirmDialog title="Hủy yêu cầu đổi hàng?" icon="cancel" danger confirmLabel="Hủy yêu cầu" busyLabel="Đang hủy…" cancelLabel="Giữ yêu cầu" onConfirm={cancel} onClose={() => setConfirmCancel(false)} describeError={e => describeApiError(e, 'Không hủy được yêu cầu.')}>
    <div className="rounded-xl bg-brand-light px-4 py-3 text-text-primary"><p className="font-medium">{selected.return.returnNumber}</p><p className="mt-0.5 text-sm text-text-secondary">Lý do hủy: {cancelReason.trim()}</p></div>
    <p>Cửa hàng sẽ không thu hồi hàng cũ và không giao hàng mới cho yêu cầu này. Nếu vẫn muốn đổi, bác gửi yêu cầu mới khi đơn còn trong hạn đổi.</p>
   </ConfirmDialog>}
  </div>}
 </section>
}
