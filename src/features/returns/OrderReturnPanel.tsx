import { useEffect, useState } from 'react'
import { returnsApi, returnStatus, type ReturnSummary, type SalesReturn } from '../../api/returnsApi'
import type { Exchangeable, ExchangeRequest } from '../../api/exchangesApi'
import { usePermissions } from '../../context/PermissionContext'
import Modal from '../../components/ui/Modal'

const money = (value: number) => value.toLocaleString('vi-VN', { style: 'currency', currency: 'VND' })
const field = 'w-full rounded-xl border border-brand-dark/20 px-3 py-2'
export default function OrderReturnPanel({ orderId, completed, onChanged, refreshKey = 0 }: { orderId: string; completed: boolean; onChanged: () => void; refreshKey?: number }) {
  const { hasPermission: has } = usePermissions()
  const [source, setSource] = useState<Exchangeable | null>(null)
  const [list, setList] = useState<ReturnSummary[]>([])
  const [page, setPage] = useState(1), [pages, setPages] = useState(1), [revision, setRevision] = useState(0)
  const [creating, setCreating] = useState(false), [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<SalesReturn | null>(null)
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [reason, setReason] = useState(''), [cancelReason, setCancelReason] = useState(''), [error, setError] = useState('')
  const canRead = has('MY_RETURNS.READ'), canCreate = has('MY_RETURNS.CREATE')
  useEffect(() => {
    if (!canRead && !canCreate) return
    let active = true
    Promise.all([canRead ? returnsApi.list(orderId, page) : Promise.resolve({ items: [], totalPages: 1 }), completed ? returnsApi.returnable(orderId) : Promise.resolve(null)])
      .then(([rows, available]) => { if (active) { setList(rows.items); setPages(rows.totalPages); setSource(available); setError('') } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Không tải được dữ liệu trả hàng.') })
    return () => { active = false }
  }, [orderId, page, revision, refreshKey, completed, canRead, canCreate])
  const refresh = () => { setRevision(v => v + 1); onChanged() }
  const open = async (id: string) => {
    setBusy(true); setError('')
    try { setSelected(await returnsApi.get(id)); setCancelReason('') } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được yêu cầu.') } finally { setBusy(false) }
  }
  const submit = async () => {
    if (busy || !source || !reason.trim()) return
    const items: ExchangeRequest['items'] = []
    for (const item of source.items) {
      let total = 0
      for (const [index, s] of item.sources.entries()) {
        const quantity = quantities[`${item.orderItemId}:${index}`] ?? 0
        if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > s.returnableBaseQuantity) { setError('Số lượng trả không hợp lệ.'); return }
        total += quantity
        if (quantity) items.push({ orderItemId: item.orderItemId, returnedBaseQuantity: quantity, reasonCode: 'OTHER', originalStockMovementItemId: s.originalStockMovementItemId, deliveryItemLotAllocationId: s.deliveryItemLotAllocationId })
      }
      if (total > item.returnableBaseQuantity) { setError(`Số lượng trả ${item.productName} vượt quá số còn được trả.`); return }
    }
    if (!items.length) { setError('Chọn ít nhất một sản phẩm cần trả.'); return }
    setBusy(true); setError('')
    try { const result = await returnsApi.create(orderId, reason.trim(), items); setCreating(false); setSelected(result); setReason(''); setQuantities({}); setPage(1); refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'Không gửi được yêu cầu trả hàng.') } finally { setBusy(false) }
  }
  if (!canRead && !canCreate) return null
  const available = source?.items.some(i => i.returnableBaseQuantity > 0 && i.sources.some(s => s.returnableBaseQuantity > 0))
  return <section className="mt-8 space-y-4 rounded-2xl border border-brand-dark/15 bg-white p-5 md:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Trả hàng</h2><p className="mt-1 text-sm text-text-secondary">Gửi yêu cầu, theo dõi kiểm tra hàng và hoàn tiền.</p></div>{completed && canCreate && <button type="button" disabled={busy || !available} onClick={() => { setCreating(true); setError('') }} className="rounded-full border border-brand-dark/30 px-4 py-2 disabled:opacity-50">Yêu cầu trả hàng</button>}</div>
    {completed && source && !available && <p className="text-sm text-text-secondary">Đơn hàng không còn số lượng đủ điều kiện trả.</p>}
    {error && !creating && <p role="alert" className="text-sm text-red-800">{error} <button type="button" className="underline" onClick={refresh}>Tải lại</button></p>}
    {list.map(item => <button key={item.id} type="button" disabled={busy} onClick={() => void open(item.id)} className="flex w-full flex-wrap justify-between gap-2 rounded-xl border p-4 text-left hover:bg-emerald-50"><span className="font-medium">{item.returnNumber}</span><span>{returnStatus[item.status] ?? item.status}</span></button>)}
    {canRead && !list.length && <p className="text-sm text-text-secondary">Chưa có yêu cầu trả hàng cho đơn này.</p>}
    {pages > 1 && <nav aria-label="Phân trang trả hàng" className="flex gap-4"><button disabled={page <= 1 || busy} onClick={() => setPage(page - 1)}>Trang trước</button><span>{page}/{pages}</span><button disabled={page >= pages || busy} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
    {creating && source && <Modal title={`Trả hàng · ${source.orderNumber}`} icon="assignment_return" busy={busy} onClose={() => setCreating(false)} footer={<><button disabled={busy} onClick={() => setCreating(false)}>Đóng</button><button form="farmer-return-form" type="submit" disabled={busy || !reason.trim()} className="rounded-full bg-brand-dark px-5 py-2 text-white disabled:opacity-50">{busy ? 'Đang gửi…' : 'Gửi yêu cầu trả hàng'}</button></>}>
      <form id="farmer-return-form" className="space-y-5" onSubmit={e => { e.preventDefault(); void submit() }}>
        <p className="text-sm text-text-secondary">Số lượng theo đơn vị cơ sở; hàng đã trả hoặc đang đổi/trả đã được trừ.</p>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {source.items.map(item => <fieldset key={item.orderItemId} disabled={busy} className="space-y-3 rounded-xl border p-4"><legend className="px-2 font-semibold">{item.productName}</legend><p className="text-sm">Đã mua: {item.fulfilledBaseQuantity} · Còn được trả: {item.returnableBaseQuantity}</p>{item.sources.map((s, index) => s.returnableBaseQuantity > 0 && item.returnableBaseQuantity > 0 && <label key={index} className="flex items-center justify-between gap-3 text-sm"><span>Lô {s.lotNumber ?? index + 1} · Tối đa {Math.min(s.returnableBaseQuantity, item.returnableBaseQuantity)}</span><input aria-label={`Số lượng trả ${item.productName}, lô ${s.lotNumber ?? index + 1}`} type="number" min={0} max={Math.min(s.returnableBaseQuantity, item.returnableBaseQuantity)} step={1} className={`${field} max-w-28`} value={quantities[`${item.orderItemId}:${index}`] ?? 0} onChange={e => setQuantities({ ...quantities, [`${item.orderItemId}:${index}`]: Number(e.target.value) })} /></label>)}</fieldset>)}
        <label className="block space-y-2 text-sm font-medium"><span>Lý do trả hàng</span><textarea required maxLength={1000} rows={3} disabled={busy} className={field} value={reason} onChange={e => setReason(e.target.value)} /></label>
      </form>
    </Modal>}
    {selected && !creating && <Modal title={`Trả hàng · ${selected.returnNumber}`} icon="assignment_return" busy={busy} onClose={() => setSelected(null)}>
      <div className="space-y-5"><span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800">{returnStatus[selected.status] ?? selected.status}</span><p>Lý do: {selected.reasonSummary ?? '—'}</p><div className="grid gap-3 sm:grid-cols-2"><p>Giá trị hàng trả: <strong>{money(selected.totalReturnAmount)}</strong></p><p>Giảm công nợ: <strong>{money(selected.totalDebtAdjustment)}</strong></p><p>Số tiền cần hoàn: <strong>{money(selected.totalRefundAmount)}</strong></p><p>Đã hoàn: <strong>{money(selected.refunds.filter(r => r.status === 'COMPLETED').reduce((total, r) => total + r.amount, 0))}</strong></p></div>
        <ul className="divide-y">{selected.items.map(item => <li key={item.id} className="py-3"><strong>{source?.items.find(i => i.orderItemId === item.orderItemId)?.productName ?? 'Sản phẩm trong đơn'}</strong><p className="text-sm text-text-secondary">{item.returnedBaseQuantity} đơn vị cơ sở{item.inspectionNote && ` · ${item.inspectionNote}`}</p></li>)}</ul>
        {selected.status === 'REQUESTED' && has('MY_RETURNS.CANCEL') && <div className="space-y-3"><label className="block text-sm">Lý do hủy<input className={field} value={cancelReason} maxLength={1000} onChange={e => setCancelReason(e.target.value)} disabled={busy} /></label><button disabled={busy || !cancelReason.trim()} className="text-red-800 disabled:opacity-50" onClick={async () => { if (!window.confirm('Xác nhận hủy yêu cầu trả hàng?')) return; setBusy(true); try { setSelected(await returnsApi.cancel(selected.id, cancelReason.trim())); refresh() } catch (e) { setError(e instanceof Error ? e.message : 'Không hủy được yêu cầu.') } finally { setBusy(false) } }}>Hủy yêu cầu trả hàng</button></div>}
        {error && <p role="alert" className="text-red-800">{error}</p>}<button disabled={busy} className="underline" onClick={() => void open(selected.id)}>Làm mới tiến trình</button>
      </div>
    </Modal>}
  </section>
}
